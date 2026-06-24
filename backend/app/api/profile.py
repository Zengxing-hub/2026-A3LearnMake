"""学生画像API"""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from pydantic import BaseModel

from app.core.database import get_db
from app.core.auth import require_auth
from app.models.models import Student, Profile, ChatHistory, QuizRecord, LearningPath, CourseProgress
from app.agents.orchestrator import orchestrator

router = APIRouter()


class CreateStudentRequest(BaseModel):
    """创建学生请求体"""
    name: str = ""


class UpdateProfileRequest(BaseModel):
    """手动更新画像请求体"""
    profile: dict = {}


@router.post("/student")
async def create_student(req: CreateStudentRequest, db: AsyncSession = Depends(get_db)):
    """创建学生并返回 student_id（无需认证，用于首次注册时的学生记录创建）"""
    student = Student(id=str(uuid.uuid4()), name=req.name)
    db.add(student)
    await db.commit()
    return {"student_id": student.id, "name": student.name}


@router.get("/")
async def get_profile(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取最新用户画像，含6个维度详情和完整度分数"""
    result = await db.execute(
        select(Profile).where(Profile.student_id == student_id).order_by(Profile.updated_at.desc()).limit(1)
    )
    profile = result.scalar_one_or_none()
    if not profile:
        return {"profile": {}, "completeness": 0.0, "missing_dims": ["全部"]}
    return {
        "profile": profile.full_profile or {},
        "completeness": profile.completeness,
        "dimensions": {
            "knowledge_base": profile.knowledge_base,
            "cognitive_style": profile.cognitive_style,
            "learning_preference": profile.learning_preference,
            "error_patterns": profile.error_patterns,
            "learning_goal": profile.learning_goal,
            "time_rhythm": profile.time_rhythm,
        },
    }


@router.put("/")
async def update_profile(req: UpdateProfileRequest, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """手动更新当前用户画像（直接写入前端提交的 profile 数据）"""
    profile_data = req.profile
    if not profile_data:
        raise HTTPException(status_code=400, detail="画像数据不能为空")

    db.add(Profile(
        id=str(uuid.uuid4()),
        student_id=student_id,
        knowledge_base=str(profile_data.get("knowledge_base", "")),
        cognitive_style=str(profile_data.get("cognitive_style", "")),
        learning_preference=str(profile_data.get("learning_preference", "")),
        error_patterns=str(profile_data.get("error_patterns", "")),
        learning_goal=str(profile_data.get("learning_goal", "")),
        time_rhythm=str(profile_data.get("time_rhythm", "")),
        completeness=profile_data.get("completeness", 0.0) if isinstance(profile_data.get("completeness"), (int, float)) else 0.0,
        full_profile=profile_data,
    ))
    await db.commit()
    return {"status": "ok", "profile": profile_data}


@router.post("/analyze")
async def analyze_profile(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """综合分析聊天记录、答题、路径和课程进度，自动生成更新后的画像"""
    # 收集聊天历史
    hist_result = await db.execute(
        select(ChatHistory)
        .where(ChatHistory.student_id == student_id)
        .order_by(ChatHistory.created_at.desc())
        .limit(30)
    )
    history_rows = hist_result.scalars().all()
    history_rows.reverse()
    history = [{"role": h.role, "content": h.content} for h in history_rows]

    # 收集做题记录
    quiz_result = await db.execute(
        select(QuizRecord)
        .where(QuizRecord.student_id == student_id)
        .order_by(QuizRecord.created_at.desc())
        .limit(30)
    )
    quiz_rows = quiz_result.scalars().all()
    quiz_data = [{"topic": q.topic, "difficulty": q.difficulty, "is_correct": q.is_correct, "student_answer": (q.student_answer or "")} for q in quiz_rows]

    # 收集学习路径
    path_result = await db.execute(
        select(LearningPath)
        .where(LearningPath.student_id == student_id)
        .order_by(LearningPath.updated_at.desc())
        .limit(2)
    )
    path_rows = path_result.scalars().all()
    path_info = ""
    for p in path_rows:
        steps = (p.path_data or {}).get("path", [])
        topics = [s.get("topic", "") for s in steps]
        path_info += f"路径进度 {p.progress}/{len(steps)}，主题: {', '.join(topics)}\n"

    # 收集课程进度
    cp_result = await db.execute(
        select(CourseProgress)
        .where(CourseProgress.student_id == student_id)
        .order_by(CourseProgress.updated_at.desc())
        .limit(1)
    )
    cp_row = cp_result.scalar_one_or_none()
    course_progress = {}
    if cp_row:
        course_progress = {"current_chapter": cp_row.current_chapter, "current_topic": cp_row.current_topic, "completed_chapters": cp_row.completed_chapters}

    # 获取当前画像作为基线
    pf_result = await db.execute(
        select(Profile).where(Profile.student_id == student_id).order_by(Profile.updated_at.desc()).limit(1)
    )
    profile_row = pf_result.scalar_one_or_none()
    current_profile = profile_row.full_profile if profile_row else {}

    # 交给 orchestrator 分析
    behavior_data = {
        "history": history,
        "quiz_data": quiz_data,
        "path_info": path_info,
        "course_progress": course_progress,
        "current_profile": current_profile,
    }

    try:
        result = await orchestrator.analyze_and_update_profile(behavior_data)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"画像分析失败: {str(e)}")

    new_profile = result.get("profile", {})
    completeness = result.get("completeness", 0.0)

    if new_profile:
        db.add(Profile(
            id=str(uuid.uuid4()),
            student_id=student_id,
            knowledge_base=str(new_profile.get("knowledge_base", "")),
            cognitive_style=str(new_profile.get("cognitive_style", "")),
            learning_preference=str(new_profile.get("learning_preference", "")),
            error_patterns=str(new_profile.get("error_patterns", "")),
            learning_goal=str(new_profile.get("learning_goal", "")),
            time_rhythm=str(new_profile.get("time_rhythm", "")),
            completeness=completeness,
            full_profile=new_profile,
        ))
        await db.commit()

    return {
        "profile": new_profile,
        "completeness": completeness,
        "analysis_summary": result.get("analysis_summary", ""),
    }
