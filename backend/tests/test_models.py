"""Unit tests for SQLAlchemy models."""
import uuid
import pytest
from sqlalchemy import select, text

from app.models.models import (
    Student, Profile, Resource, LearningPath,
    QuizRecord, ChatHistory, CourseProgress, QARecord,
)


class TestStudentModel:
    async def test_create_student(self, db_session):
        sid = str(uuid.uuid4())
        student = Student(id=sid, name="测试用户", username="testuser", password_hash="hash123")
        db_session.add(student)
        await db_session.commit()

        result = await db_session.execute(select(Student).where(Student.id == sid))
        fetched = result.scalar_one()
        assert fetched.name == "测试用户"
        assert fetched.username == "testuser"
        assert fetched.password_hash == "hash123"
        assert fetched.created_at is not None

    async def test_unique_username_constraint(self, db_session):
        sid1 = str(uuid.uuid4())
        sid2 = str(uuid.uuid4())
        db_session.add(Student(id=sid1, username="unique_user", name="User1"))
        await db_session.commit()
        db_session.add(Student(id=sid2, username="unique_user", name="User2"))
        from sqlalchemy.exc import IntegrityError
        with pytest.raises(IntegrityError):
            await db_session.commit()
        await db_session.rollback()


class TestProfileModel:
    async def test_create_profile(self, db_session):
        pid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        profile = Profile(
            id=pid, student_id=sid,
            knowledge_base="Python基础",
            cognitive_style="视觉型",
            learning_preference="视频教程",
            error_patterns="拼写错误多",
            learning_goal="掌握Python",
            time_rhythm="每天2小时",
            completeness=0.5,
            full_profile={"knowledge_base": "Python基础", "cognitive_style": "视觉型"},
        )
        db_session.add(profile)
        await db_session.commit()

        result = await db_session.execute(select(Profile).where(Profile.id == pid))
        fetched = result.scalar_one()
        assert fetched.knowledge_base == "Python基础"
        assert fetched.completeness == 0.5
        assert fetched.full_profile["cognitive_style"] == "视觉型"
        assert fetched.created_at is not None

    async def test_profile_defaults(self, db_session):
        pid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        profile = Profile(id=pid, student_id=sid)
        db_session.add(profile)
        await db_session.commit()

        result = await db_session.execute(select(Profile).where(Profile.id == pid))
        fetched = result.scalar_one()
        assert fetched.knowledge_base == ""
        assert fetched.completeness == 0.0
        assert fetched.full_profile == {}


class TestResourceModel:
    async def test_create_resource(self, db_session):
        rid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        resource = Resource(
            id=rid, student_id=sid, type="doc",
            topic="Python入门", content="# Python 基础教程",
            metadata_json={"source": "AI生成"},
        )
        db_session.add(resource)
        await db_session.commit()

        result = await db_session.execute(select(Resource).where(Resource.id == rid))
        fetched = result.scalar_one()
        assert fetched.type == "doc"
        assert fetched.topic == "Python入门"
        assert "Python" in fetched.content


class TestLearningPathModel:
    async def test_create_learning_path(self, db_session):
        lid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        path_data = {
            "path": [
                {"topic": "Python基础", "difficulty": "easy"},
                {"topic": "面向对象", "difficulty": "medium"},
                {"topic": "项目实战", "difficulty": "hard"},
            ]
        }
        lp = LearningPath(id=lid, student_id=sid, path_data=path_data, progress=0)
        db_session.add(lp)
        await db_session.commit()

        result = await db_session.execute(select(LearningPath).where(LearningPath.id == lid))
        fetched = result.scalar_one()
        assert len(fetched.path_data["path"]) == 3
        assert fetched.progress == 0


class TestQuizRecordModel:
    async def test_create_quiz_record(self, db_session):
        qid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        quiz = QuizRecord(
            id=qid, student_id=sid, topic="变量作用域",
            quiz_type="单选", difficulty="medium",
            question="Python中变量的作用域有几种？",
            student_answer="2种", correct_answer="4种",
            is_correct=0,
        )
        db_session.add(quiz)
        await db_session.commit()

        result = await db_session.execute(select(QuizRecord).where(QuizRecord.id == qid))
        fetched = result.scalar_one()
        assert fetched.is_correct == 0
        assert fetched.quiz_type == "单选"


class TestChatHistoryModel:
    async def test_create_chat_history(self, db_session):
        cid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        chat = ChatHistory(
            id=cid, student_id=sid, role="user", content="什么是装饰器？",
        )
        db_session.add(chat)
        await db_session.commit()

        result = await db_session.execute(select(ChatHistory).where(ChatHistory.id == cid))
        fetched = result.scalar_one()
        assert fetched.role == "user"
        assert "装饰器" in fetched.content
        assert fetched.message_type == "text"  # default


class TestCourseProgressModel:
    async def test_create_course_progress(self, db_session):
        cid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        cp = CourseProgress(
            id=cid, student_id=sid, current_chapter=2,
            current_topic="列表推导式",
            completed_chapters=[1], quiz_scores={"ch1": 85},
        )
        db_session.add(cp)
        await db_session.commit()

        result = await db_session.execute(select(CourseProgress).where(CourseProgress.id == cid))
        fetched = result.scalar_one()
        assert fetched.current_chapter == 2
        assert fetched.completed_chapters == [1]
        assert fetched.quiz_scores["ch1"] == 85


class TestQARecordModel:
    async def test_create_qa_record(self, db_session):
        qid = str(uuid.uuid4())
        sid = str(uuid.uuid4())
        questions = {
            "questions": [
                {"question": "什么是GIL？", "answer": "全局解释器锁"},
                {"question": "什么是协程？", "answer": "异步编程模式"},
            ]
        }
        qa = QARecord(id=qid, student_id=sid, questions_json=questions)
        db_session.add(qa)
        await db_session.commit()

        result = await db_session.execute(select(QARecord).where(QARecord.id == qid))
        fetched = result.scalar_one()
        assert len(fetched.questions_json["questions"]) == 2
