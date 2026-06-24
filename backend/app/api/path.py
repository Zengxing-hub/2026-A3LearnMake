"""学习路径API"""
import json
import uuid
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.auth import require_auth
from app.core.llm import llm_client
from app.models.models import LearningPath, Profile, ChatHistory, CourseProgress, QuizRecord
from app.agents.orchestrator import orchestrator
from app.core.profile_helpers import trigger_profile_analysis

router = APIRouter()


class SavePathBody(BaseModel):
    """保存路径请求体"""
    path_data: dict


class GenerateDraftBody(BaseModel):
    """生成路径草稿请求体"""
    previous_path: dict = {}  # 上一阶段路径，用于生成下一阶段
    user_topic: str = ""      # 用户指定的主题


@router.get("/")
async def get_path(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户最新的学习路径（含路径数据列表和当前进度）"""
    result = await db.execute(
        select(LearningPath)
        .where(LearningPath.student_id == student_id)
        .order_by(LearningPath.updated_at.desc())
        .limit(1)
    )
    path = result.scalar_one_or_none()
    if not path:
        return {"path": [], "progress": 0}
    return {
        "id": path.id,
        "path": path.path_data,
        "progress": path.progress,
    }


@router.put("/{path_id}/progress")
async def update_progress(path_id: str, step: int, db: AsyncSession = Depends(get_db)):
    """更新指定路径的学习进度（step 为当前完成到的步骤索引），完成后静默触发画像分析"""
    result = await db.execute(select(LearningPath).where(LearningPath.id == path_id))
    path = result.scalar_one_or_none()
    if not path:
        return {"error": "路径不存在"}
    path.progress = step
    await db.commit()

    # 静默触发画像分析（学习进度变化反映学习节奏）
    _ = trigger_profile_analysis(db, path.student_id)

    return {"progress": path.progress}


@router.post("/generate-draft")
async def generate_path_draft(body: GenerateDraftBody = GenerateDraftBody(), db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """生成学习路径草稿（汇集画像、历史、课程进度等上下文，调用 orchestrator 生成）

    参数:
        body.previous_path: 上一阶段路径数据，传入后生成后续阶段
        body.user_topic: 用户指定的学习主题
    返回:
        draft: 包含路径步骤列表的草稿
    """
    # 查询画像
    pf_result = await db.execute(
        select(Profile).where(Profile.student_id == student_id)
        .order_by(Profile.updated_at.desc()).limit(1)
    )
    profile_row = pf_result.scalar_one_or_none()
    profile = profile_row.full_profile if profile_row else {}

    # 查询聊天历史
    hist_result = await db.execute(
        select(ChatHistory)
        .where(ChatHistory.student_id == student_id)
        .order_by(ChatHistory.created_at.desc())
        .limit(10)
    )
    history_rows = hist_result.scalars().all()
    history_rows.reverse()
    history = [{"role": h.role, "content": h.content} for h in history_rows]

    # 查询课程进度
    cp_result = await db.execute(
        select(CourseProgress)
        .where(CourseProgress.student_id == student_id)
        .order_by(CourseProgress.updated_at.desc())
    )
    cp_row = cp_result.scalar_one_or_none()
    course_progress = {}
    if cp_row:
        course_progress = {
            "current_chapter": cp_row.current_chapter,
            "current_topic": cp_row.current_topic,
            "completed_chapters": cp_row.completed_chapters,
        }

    context = {
        "student_id": student_id,
        "profile": profile,
        "history": history,
        "course_progress": course_progress,
        "previous_path": body.previous_path,
        "user_topic": body.user_topic,
    }

    try:
        draft = await orchestrator.generate_path_plan(context)
        return {"draft": draft}
    except Exception as e:
        return {"error": str(e)}


@router.post("/save")
async def save_path(body: SavePathBody, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """保存用户确认编辑后的学习路径，返回刚写入的完整路径记录"""
    db.add(LearningPath(
        id=str(uuid.uuid4()),
        student_id=student_id,
        path_data=body.path_data,
    ))
    await db.commit()
    # 返回刚保存的路径
    result = await db.execute(
        select(LearningPath)
        .where(LearningPath.student_id == student_id)
        .order_by(LearningPath.updated_at.desc())
        .limit(1)
    )
    path = result.scalar_one_or_none()
    return {"id": path.id, "path": path.path_data, "progress": path.progress}


@router.post("/{path_id}/knowledge-summary")
async def generate_knowledge_summary(path_id: str, db: AsyncSession = Depends(get_db)):
    """为已完成的路径生成200-300字知识总结（调用 LLM），LLM 不可用时使用降级方案"""
    result = await db.execute(select(LearningPath).where(LearningPath.id == path_id))
    path = result.scalar_one_or_none()
    if not path:
        return {"error": "路径不存在"}

    path_data = path.path_data or {}
    steps = path_data.get("path", [])
    if not steps:
        return {"summary": "暂无学习内容"}

    topics = "\n".join([f"{s.get('step', i+1)}. {s.get('topic', '未知主题')} (类型: {s.get('resource_type', '综合')})" for i, s in enumerate(steps)])

    messages = [
        {"role": "system", "content": "你是一个学习总结专家。学生刚刚完成了一个学习路径中的所有步骤。请根据路径中的主题，生成一段200-300字的知识总结，概括学生学到的核心知识点和技能。用亲切鼓励的语气，中文输出。不要使用markdown格式。"},
        {"role": "user", "content": f"学习路径包含以下步骤:\n{topics}\n\n请生成知识总结:"},
    ]
    try:
        summary = await llm_client.chat(messages, temperature=0.5)
        return {"summary": summary.strip()}
    except Exception:
        return {"summary": summary_fallback(steps)}


def summary_fallback(steps):
    """当LLM不可用时的降级总结"""
    topic_list = "、".join([s.get("topic", "") for s in steps if s.get("topic")])
    return f"恭喜你完成了全部{len(steps)}个学习步骤！你学习了以下知识领域：{topic_list}。建议在实际项目中多加练习以巩固这些知识。"
