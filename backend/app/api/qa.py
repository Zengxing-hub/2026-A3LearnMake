"""AI提问API"""
import json
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import require_auth
from app.core.llm import llm_client
from app.models.models import QARecord, ChatHistory, Profile, CourseProgress, QuizRecord, LearningPath
from app.agents.qa_agent import QAAgent

router = APIRouter()
qa_agent = QAAgent()


class QAGenerateRequest(BaseModel):
    """AI提问生成请求体"""
    topic: str = ""  # 指定主题，为空则根据上下文自动推断


@router.post("/generate")
async def generate_qa(req: QAGenerateRequest, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """生成3个AI提问并作答（汇集聊天历史、课程进度、画像、路径和答题表现作为上下文）"""
    # 查询聊天历史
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

    # 查询最新画像
    profile_result = await db.execute(
        select(Profile)
        .where(Profile.student_id == student_id)
        .order_by(Profile.updated_at.desc())
    )
    profile_row = profile_result.scalar_one_or_none()

    # 查询当前学习路径
    path_result = await db.execute(
        select(LearningPath)
        .where(LearningPath.student_id == student_id)
        .order_by(LearningPath.updated_at.desc())
        .limit(1)
    )
    current_path = path_result.scalar_one_or_none()
    path_info = {}
    if current_path and current_path.path_data:
        steps = current_path.path_data.get("path", [])
        if 0 <= (current_path.progress or 0) < len(steps):
            path_info = {
                "current_topic": steps[current_path.progress or 0].get("topic", ""),
                "progress": current_path.progress,
                "total_steps": len(steps),
            }

    # 查询最近答题情况
    quiz_result = await db.execute(
        select(QuizRecord).where(QuizRecord.student_id == student_id)
        .order_by(QuizRecord.created_at.desc()).limit(20)
    )
    quiz_rows = quiz_result.scalars().all()
    quiz_info = {}
    if quiz_rows:
        correct = sum(1 for q in quiz_rows if q.is_correct)
        quiz_info = {"total": len(quiz_rows), "correct": correct}

    context = {
        "student_id": student_id,
        "profile": profile_row.full_profile if profile_row else {},
        "history": [{"role": h.role, "content": h.content} for h in history],
        "course_progress": {
            "current_chapter": course_progress.current_chapter if course_progress else 1,
            "current_topic": course_progress.current_topic if course_progress else "",
            "completed_chapters": course_progress.completed_chapters if course_progress else [],
        },
        "learning_path": path_info,
        "quiz_performance": quiz_info,
    }

    # 构建用户消息（包含自定义主题）
    user_message = "生成AI提问"
    if req.topic:
        user_message = f"生成关于《{req.topic}》的AI提问，完全围绕这个主题出题"

    # 调用QA agent
    qa_content = ""
    async for chunk in qa_agent.run(
        user_message=user_message,
        params={},
        context=context,
        llm_client=llm_client,
    ):
        data = json.loads(chunk)
        if data.get("type") == "qa":
            qa_content = data.get("content", "")

    if not qa_content:
        raise HTTPException(500, "AI提问生成失败")

    # 解析结果
    try:
        questions_json = json.loads(qa_content) if isinstance(qa_content, str) else qa_content
    except json.JSONDecodeError:
        questions_json = {"topic": "", "questions": [], "raw": qa_content}

    # 存储
    record = QARecord(
        id=str(uuid.uuid4()),
        student_id=student_id,
        questions_json=questions_json,
    )
    db.add(record)
    await db.commit()
    await db.refresh(record)

    return {
        "id": record.id,
        "questions_json": questions_json,
        "created_at": record.created_at.isoformat() if record.created_at else "",
    }


@router.get("/records")
async def get_qa_records(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户的AI提问记录列表（最近20条）"""
    result = await db.execute(
        select(QARecord)
        .where(QARecord.student_id == student_id)
        .order_by(QARecord.created_at.desc())
        .limit(20)
    )
    records = result.scalars().all()
    return {
        "records": [
            {
                "id": r.id,
                "questions_json": r.questions_json,
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in records
        ]
    }
