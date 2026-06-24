"""课程进度API"""
import uuid
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import require_auth
from app.models.models import CourseProgress

router = APIRouter()


class ProgressUpdate(BaseModel):
    """课程进度更新请求体"""
    current_chapter: int = 1
    current_topic: str = ""
    completed_chapters: list[int] = []
    quiz_scores: dict = {}


@router.get("/")
async def get_progress(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户课程进度（当前章节、主题、已完成章节列表和测验分数）"""
    result = await db.execute(
        select(CourseProgress)
        .where(CourseProgress.student_id == student_id)
        .order_by(CourseProgress.updated_at.desc())
    )
    progress = result.scalar_one_or_none()

    if not progress:
        return {
            "current_chapter": 1,
            "current_topic": "",
            "completed_chapters": [],
            "quiz_scores": {},
        }

    return {
        "id": progress.id,
        "current_chapter": progress.current_chapter,
        "current_topic": progress.current_topic,
        "completed_chapters": progress.completed_chapters or [],
        "quiz_scores": progress.quiz_scores or {},
    }


@router.post("/")
async def update_progress(data: ProgressUpdate, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """更新当前用户课程进度（不存在则创建新记录）"""
    result = await db.execute(
        select(CourseProgress)
        .where(CourseProgress.student_id == student_id)
        .order_by(CourseProgress.updated_at.desc())
    )
    progress = result.scalar_one_or_none()

    if progress:
        progress.current_chapter = data.current_chapter
        progress.current_topic = data.current_topic
        progress.completed_chapters = data.completed_chapters
        progress.quiz_scores = data.quiz_scores
    else:
        progress = CourseProgress(
            id=str(uuid.uuid4()),
            student_id=student_id,
            current_chapter=data.current_chapter,
            current_topic=data.current_topic,
            completed_chapters=data.completed_chapters,
            quiz_scores=data.quiz_scores,
        )
        db.add(progress)

    await db.commit()
    return {"status": "ok", "current_chapter": progress.current_chapter}
