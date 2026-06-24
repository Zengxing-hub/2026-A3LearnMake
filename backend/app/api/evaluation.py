"""学习效果评估API"""
import uuid
from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.auth import require_auth
from app.models.models import QuizRecord, ChatHistory, Profile as ProfileModel, LearningPath, CourseProgress
from app.agents.evaluation_agent import evaluation_agent
from app.agents.quiz_agent import QuizAgent
from app.agents.orchestrator import orchestrator
from app.core.profile_helpers import trigger_profile_analysis

router = APIRouter()

quiz_agent = QuizAgent()


class QuizAnswerRequest(BaseModel):
    """答题记录请求体"""
    topic: str = ""
    quiz_type: str = ""
    difficulty: str = ""
    question: str = ""
    student_answer: str = ""
    correct_answer: str = ""
    is_correct: bool = False


@router.post("/record")
async def save_quiz_answer(req: QuizAnswerRequest, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """保存单条答题记录，保存后静默触发画像分析"""
    record = QuizRecord(
        id=str(uuid.uuid4()),
        student_id=student_id,
        topic=req.topic,
        quiz_type=req.quiz_type,
        difficulty=req.difficulty,
        question=req.question,
        student_answer=req.student_answer,
        correct_answer=req.correct_answer,
        is_correct=1 if req.is_correct else 0,
    )
    db.add(record)
    await db.commit()

    # 静默触发画像分析（基于最新的做题数据）
    _ = trigger_profile_analysis(db, student_id)

    return {"status": "ok", "id": record.id}


@router.get("/report")
async def get_evaluation(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户学习评估报告（基于最近100条答题记录，用 evaluation_agent 分析，>=3条记录时调用 LLM 深入评估）"""
    result = await db.execute(
        select(QuizRecord)
        .where(QuizRecord.student_id == student_id)
        .order_by(QuizRecord.created_at.desc())
        .limit(100)
    )
    records = result.scalars().all()

    data = [
        {
            "topic": r.topic,
            "quiz_type": r.quiz_type,
            "difficulty": r.difficulty,
            "question": r.question,
            "student_answer": r.student_answer,
            "correct_answer": r.correct_answer,
            "is_correct": r.is_correct,
        }
        for r in records
    ]

    report = evaluation_agent.analyze(data)

    if len(records) >= 3:
        from app.core.llm import llm_client
        report = await evaluation_agent.evaluate_with_llm(data, llm_client, basic=report)

    return report


@router.post("/quiz")
async def generate_eval_quiz(
    topic: str = "",
    question_count: int = 8,
    db: AsyncSession = Depends(get_db),
    student_id: str = Depends(require_auth),
):
    """基于聊天历史、画像、路径和答题弱项，个性化生成练习题

    分析学生最近的对话了解当前学习上下文，
    结合答题记录中的薄弱知识点，生成针对性题目。
    """
    from app.core.llm import llm_client
    from app.models.models import Profile as ProfileModel

    # 1. 获取最近聊天记录以了解学习上下文
    chat_result = await db.execute(
        select(ChatHistory)
        .where(ChatHistory.student_id == student_id)
        .order_by(ChatHistory.created_at.desc())
        .limit(20)
    )
    chat_records = chat_result.scalars().all()
    chat_records.reverse()

    # 从聊天记录中提取当前学习主题
    chat_context = ""
    if chat_records:
        lines = []
        for r in chat_records:
            role_tag = "学生" if r.role == "user" else "AI"
            content = r.content[:200] if r.content else ""
            lines.append(f"{role_tag}: {content}")
        chat_context = "\n".join(lines)

    # 2. 获取答题记录以找出薄弱知识点
    result = await db.execute(
        select(QuizRecord)
        .where(QuizRecord.student_id == student_id)
        .order_by(QuizRecord.created_at.desc())
        .limit(50)
    )
    records = result.scalars().all()

    # 3. 获取学生画像
    profile_result = await db.execute(
        select(ProfileModel).where(ProfileModel.student_id == student_id)
    )
    profile_row = profile_result.scalars().first()
    profile = profile_row.full_profile if profile_row else {}

    # 4. 获取当前学习路径进度
    path_result = await db.execute(
        select(LearningPath)
        .where(LearningPath.student_id == student_id)
        .order_by(LearningPath.updated_at.desc())
        .limit(1)
    )
    current_path_row = path_result.scalar_one_or_none()
    path_context = ""
    if current_path_row and current_path_row.path_data:
        steps = current_path_row.path_data.get("path", [])
        if 0 <= (current_path_row.progress or 0) < len(steps):
            current_step = steps[current_path_row.progress or 0]
            path_context = f"当前学习路径: 正在学「{current_step.get('topic', '')}」(进度{current_path_row.progress}/{len(steps)})"
            # 优先用路径当前主题作为 topic
            if not topic:
                topic = current_step.get("topic", "")

    # 5. 分析答题记录确定薄弱知识点
    weak_topics = []
    if records:
        data = [
            {
                "topic": r.topic,
                "quiz_type": r.quiz_type,
                "difficulty": r.difficulty,
                "is_correct": r.is_correct,
            }
            for r in records
        ]
        basic = evaluation_agent.analyze(data)
        weak_topics = basic.get("weak_topics", [])

    # 6. 如果未指定主题，从聊天记录中推导
    if not topic and chat_records:
        topic = _extract_topic_from_chat(chat_records, profile)

    quiz_data = await quiz_agent.generate_targeted(
        topic=topic or "计算机基础",
        weak_topics=weak_topics,
        profile=profile,
        chat_context=chat_context,
        path_context=path_context,
        question_count=question_count,
        llm_client=llm_client,
    )

    return {
        "quizzes": quiz_data.get("quizzes", []),
        "weak_topics": weak_topics,
        "topic": topic or "计算机基础",
    }


def _extract_topic_from_chat(chat_records, profile: dict) -> str:
    """从最近的聊天记录中提取最相关的学习主题"""
    # 只取用户消息，分析其主要关注点
    user_msgs = [r for r in chat_records if r.role == "user"]
    if not user_msgs:
        return ""

    # 从后往前查找含特定关键词的消息（最能反映当前需求）
    for msg in reversed(user_msgs):
        content = msg.content or ""
        for keyword in ["生成", "出几道", "写一个", "讲解", "帮我", "什么是", "解释"]:
            if keyword in content:
                return content[:30]

    # 降级：取最近一条用户消息的前30字
    return user_msgs[-1].content[:30] if user_msgs[-1].content else ""


@router.get("/records")
async def get_records(db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户答题记录列表（最近50条，含题目、答案和正误标记）"""
    result = await db.execute(
        select(QuizRecord)
        .where(QuizRecord.student_id == student_id)
        .order_by(QuizRecord.created_at.desc())
        .limit(50)
    )
    records = result.scalars().all()
    return {
        "records": [
            {
                "id": r.id,
                "topic": r.topic,
                "quiz_type": r.quiz_type,
                "difficulty": r.difficulty,
                "question": r.question[:100],
                "student_answer": r.student_answer,
                "correct_answer": r.correct_answer,
                "is_correct": r.is_correct,
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in records
        ]
    }
