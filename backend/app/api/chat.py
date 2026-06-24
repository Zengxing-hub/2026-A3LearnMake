"""对话API - SSE流式输出"""
import json
import uuid
from fastapi import APIRouter, Depends
from sse_starlette.sse import EventSourceResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import require_auth
from app.agents.orchestrator import orchestrator
from app.models.models import ChatHistory, Profile, Resource, LearningPath, CourseProgress, QuizRecord

router = APIRouter()

# 画像分析节流：每个学生每N次对话才分析一次
_profile_analysis_counter: dict[str, int] = {}
_PROFILE_ANALYSIS_INTERVAL = 3  # 每3次对话分析一次


class ChatRequest(BaseModel):
    """聊天请求体"""
    message: str
    profile: dict = {}


RESOURCE_TYPES = {"doc", "mindmap", "quiz", "code", "video_script"}
TYPE_NORMALIZE = {"video_script": "video"}


@router.post("/stream")
async def chat_stream(req: ChatRequest, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """
    SSE 流式对话接口
    - 汇集对话历史、课程进度、学习路径、答题表现等上下文
    - 交由 orchestrator 智能体处理后以 SSE 事件流返回
    - 自动保存消息、资源、路径、画像，并触发课程进度检测
    """

    async def event_generator():
        # 查询历史对话（最近10条）
        result = await db.execute(
            select(ChatHistory)
            .where(ChatHistory.student_id == student_id)
            .order_by(ChatHistory.created_at.desc())
            .limit(10)
        )
        history = result.scalars().all()
        history.reverse()

        # 查询课程进度
        cp_result = await db.execute(
            select(CourseProgress)
            .where(CourseProgress.student_id == student_id)
            .order_by(CourseProgress.updated_at.desc())
        )
        course_progress = cp_result.scalar_one_or_none()

        # 查询当前学习路径
        path_result = await db.execute(
            select(LearningPath)
            .where(LearningPath.student_id == student_id)
            .order_by(LearningPath.updated_at.desc())
            .limit(1)
        )
        current_path = path_result.scalar_one_or_none()
        path_context = {}
        if current_path and current_path.path_data:
            steps = current_path.path_data.get("path", [])
            path_context = {
                "progress": current_path.progress or 0,
                "total_steps": len(steps),
                "current_topic": steps[current_path.progress].get("topic", "") if 0 <= (current_path.progress or 0) < len(steps) else "",
                "all_topics": [s.get("topic", "") for s in steps],
            }

        # 查询最近答题表现
        quiz_result = await db.execute(
            select(QuizRecord)
            .where(QuizRecord.student_id == student_id)
            .order_by(QuizRecord.created_at.desc())
            .limit(30)
        )
        quiz_rows = quiz_result.scalars().all()
        quiz_context = {}
        if quiz_rows:
            correct = sum(1 for q in quiz_rows if q.is_correct)
            wrong_topics = list(set(q.topic for q in quiz_rows if not q.is_correct and q.topic))
            quiz_context = {
                "total_questions": len(quiz_rows),
                "correct_rate": round(correct / len(quiz_rows) * 100),
                "weak_topics": wrong_topics[:5],
            }

        context = {
            "student_id": student_id,
            "profile": req.profile,
            "history": [{"role": h.role, "content": h.content} for h in history],
            "course_progress": {
                "current_chapter": course_progress.current_chapter,
                "current_topic": course_progress.current_topic,
                "completed_chapters": course_progress.completed_chapters or [],
            } if course_progress else {
                "current_chapter": 1,
                "current_topic": "",
                "completed_chapters": [],
            },
            "learning_path": path_context,
            "quiz_performance": quiz_context,
        }

        # 保存用户消息
        user_msg = ChatHistory(
            id=str(uuid.uuid4()),
            student_id=student_id,
            role="user",
            content=req.message,
        )
        db.add(user_msg)
        await db.commit()

        # 智能体执行
        assistant_text = ""
        resource_content = {}  # type -> accumulated content
        resource_topic = req.message[:200]
        path_data = None

        async for chunk in orchestrator.execute(req.message, context):
            try:
                data = json.loads(chunk)
            except json.JSONDecodeError:
                continue
            yield {"event": "message", "data": chunk}

            msg_type = data.get("type", "")
            content = data.get("content", "")

            # 收集文本（text类型 + 资源类型都算助手回复内容）
            if msg_type in ("text", "doc", "code"):
                assistant_text += content
            elif msg_type in ("mindmap", "quiz", "video_script"):
                assistant_text = content  # 非流式类型，整段替换

            # 收集资源内容
            if msg_type in RESOURCE_TYPES:
                resource_content[msg_type] = resource_content.get(msg_type, "") + content

            # 收集路径数据
            if msg_type == "path":
                path_data = content

            # 保存画像更新
            if msg_type == "profile_update":
                new_profile = data.get("profile", {})
                db.add(Profile(
                    id=str(uuid.uuid4()),
                    student_id=student_id,
                    knowledge_base=str(new_profile.get("knowledge_base", "")),
                    cognitive_style=str(new_profile.get("cognitive_style", "")),
                    learning_preference=str(new_profile.get("learning_preference", "")),
                    error_patterns=str(new_profile.get("error_patterns", "")),
                    learning_goal=str(new_profile.get("learning_goal", "")),
                    time_rhythm=str(new_profile.get("time_rhythm", "")),
                    completeness=data.get("completeness", 0.0),
                    full_profile=new_profile,
                ))
                await db.commit()

        # 保存助手回复
        if assistant_text:
            db.add(ChatHistory(
                id=str(uuid.uuid4()),
                student_id=student_id,
                role="assistant",
                content=assistant_text,
            ))
            await db.commit()

        # 保存生成的资源
        for res_type, content in resource_content.items():
            if content.strip():
                db.add(Resource(
                    id=str(uuid.uuid4()),
                    student_id=student_id,
                    type=TYPE_NORMALIZE.get(res_type, res_type),
                    topic=resource_topic,
                    content=content,
                ))
        await db.commit()

        # 保存学习路径
        if path_data:
            try:
                db.add(LearningPath(
                    id=str(uuid.uuid4()),
                    student_id=student_id,
                    path_data=json.loads(path_data) if isinstance(path_data, str) else path_data,
                ))
                await db.commit()
            except (json.JSONDecodeError, Exception):
                pass

        yield {"event": "done", "data": json.dumps({"status": "complete"})}

        # 自动检测并更新课程进度
        try:
            chapter_info = await orchestrator.detect_chapter_progress(req.message, assistant_text)
            if chapter_info.get("chapter", 0) > 0:
                existing_cp = await db.execute(
                    select(CourseProgress).where(CourseProgress.student_id == student_id)
                    .order_by(CourseProgress.updated_at.desc())
                )
                cp = existing_cp.scalar_one_or_none()
                new_chapter = chapter_info["chapter"]
                new_topic = chapter_info.get("topic", "")
                if cp:
                    if new_chapter not in (cp.completed_chapters or []):
                        completed = list(cp.completed_chapters or [])
                        if cp.current_chapter and cp.current_chapter not in completed:
                            completed.append(cp.current_chapter)
                        cp.current_chapter = new_chapter
                        cp.current_topic = new_topic
                        cp.completed_chapters = completed
                else:
                    cp = CourseProgress(
                        id=str(uuid.uuid4()), student_id=student_id,
                        current_chapter=new_chapter, current_topic=new_topic,
                        completed_chapters=[], quiz_scores={},
                    )
                    db.add(cp)
                await db.commit()
        except Exception:
            pass

        # 静默分析并更新用户画像（节流：每N次对话分析一次）
        from app.core.profile_helpers import trigger_profile_analysis
        counter_key = student_id
        _profile_analysis_counter[counter_key] = _profile_analysis_counter.get(counter_key, 0) + 1
        if _profile_analysis_counter[counter_key] >= _PROFILE_ANALYSIS_INTERVAL:
            _profile_analysis_counter[counter_key] = 0
            await trigger_profile_analysis(db, student_id)

    return EventSourceResponse(event_generator())


@router.get("/history")
async def get_history(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户聊天记录（最多50条，按时间升序）"""
    result = await db.execute(
        select(ChatHistory)
        .where(ChatHistory.student_id == student_id)
        .order_by(ChatHistory.created_at.asc())
        .limit(50)
    )
    messages = result.scalars().all()
    return {
        "messages": [
            {"role": m.role, "content": m.content, "type": m.message_type}
            for m in messages
        ]
    }
