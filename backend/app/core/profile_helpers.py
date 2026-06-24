"""画像分析共享工具

收集学生多维度行为数据（聊天记录、答题记录、学习路径、课程进度），
调用 AI 编排器进行画像分析并持久化更新结果。
"""
import logging
import uuid
from sqlalchemy import select
from app.models.models import ChatHistory, QuizRecord, LearningPath, CourseProgress, Profile
from app.agents.orchestrator import orchestrator

logger = logging.getLogger("learnmate.profile")


async def trigger_profile_analysis(db, student_id: str):
    """静默触发画像分析，收集行为数据后调用 AI 编排器更新画像，失败仅记日志不抛异常"""
    try:
        # 获取最近 20 条聊天记录
        hist_result = await db.execute(
            select(ChatHistory).where(ChatHistory.student_id == student_id)
            .order_by(ChatHistory.created_at.desc()).limit(20)
        )
        history_rows = hist_result.scalars().all()
        history_rows.reverse()  # 按时间正序排列
        history = [{"role": h.role, "content": h.content} for h in history_rows]

        # 获取最近 30 条答题记录
        qz_result = await db.execute(
            select(QuizRecord).where(QuizRecord.student_id == student_id)
            .order_by(QuizRecord.created_at.desc()).limit(30)
        )
        quiz_rows = qz_result.scalars().all()
        quiz_data = [{"topic": q.topic, "is_correct": q.is_correct, "student_answer": (q.student_answer or "")} for q in quiz_rows]

        # 获取最近 2 个学习路径及进度
        path_result = await db.execute(
            select(LearningPath).where(LearningPath.student_id == student_id)
            .order_by(LearningPath.updated_at.desc()).limit(2)
        )
        path_rows = path_result.scalars().all()
        path_info = ""
        for p in path_rows:
            steps = (p.path_data or {}).get("path", [])
            topics = [s.get("topic", "") for s in steps]
            path_info += f"进度 {p.progress}/{len(steps)}，主题: {', '.join(topics)}\n"

        # 获取最新课程进度
        cp_result = await db.execute(
            select(CourseProgress).where(CourseProgress.student_id == student_id)
            .order_by(CourseProgress.updated_at.desc()).limit(1)
        )
        cp_row = cp_result.scalar_one_or_none()
        course_progress = {}
        if cp_row:
            course_progress = {"current_chapter": cp_row.current_chapter, "completed_chapters": cp_row.completed_chapters}

        # 获取当前已有画像作为上下文
        pf_result = await db.execute(
            select(Profile).where(Profile.student_id == student_id)
            .order_by(Profile.updated_at.desc()).limit(1)
        )
        profile_row = pf_result.scalar_one_or_none()
        current_profile = profile_row.full_profile if profile_row else {}

        # 如果没有任何行为数据，则跳过分析
        if not history and not quiz_data:
            logger.debug(f"学生 {student_id} 尚无足够行为数据，跳过画像分析")
            return

        # 调用 AI 编排器进行画像分析
        result = await orchestrator.analyze_and_update_profile({
            "history": history, "quiz_data": quiz_data, "path_info": path_info,
            "course_progress": course_progress, "current_profile": current_profile,
        })
        new_profile = result.get("profile", {})
        if new_profile:
            db.add(Profile(
                id=str(uuid.uuid4()), student_id=student_id,
                knowledge_base=str(new_profile.get("knowledge_base", "")),
                cognitive_style=str(new_profile.get("cognitive_style", "")),
                learning_preference=str(new_profile.get("learning_preference", "")),
                error_patterns=str(new_profile.get("error_patterns", "")),
                learning_goal=str(new_profile.get("learning_goal", "")),
                time_rhythm=str(new_profile.get("time_rhythm", "")),
                completeness=result.get("completeness", 0.0),
                full_profile=new_profile,
            ))
            await db.commit()
            logger.info(f"学生 {student_id} 画像已自动更新 (completeness={result.get('completeness', 0):.2f})")
    except Exception as e:
        logger.warning(f"画像分析失败 (student={student_id}): {e}")
