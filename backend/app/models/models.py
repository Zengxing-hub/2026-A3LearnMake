from sqlalchemy import Column, String, Text, DateTime, Integer, JSON, Float
from sqlalchemy.sql import func
from app.core.database import Base


class Student(Base):
    __tablename__ = "students"

    id = Column(String(36), primary_key=True)
    name = Column(String(100))
    username = Column(String(50), unique=True, index=True, nullable=True)
    password_hash = Column(String(200), nullable=True)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Profile(Base):
    __tablename__ = "profiles"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    knowledge_base = Column(Text, default="")
    cognitive_style = Column(String(50), default="")
    learning_preference = Column(Text, default="")
    error_patterns = Column(Text, default="")
    learning_goal = Column(String(200), default="")
    time_rhythm = Column(String(200), default="")
    completeness = Column(Float, default=0.0)
    full_profile = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class Resource(Base):
    __tablename__ = "resources"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    type = Column(String(50), nullable=False)
    topic = Column(String(200))
    content = Column(Text)
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())


class LearningPath(Base):
    __tablename__ = "learning_paths"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    path_data = Column(JSON, default=dict)
    progress = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class QuizRecord(Base):
    __tablename__ = "quiz_records"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    topic = Column(String(200))
    quiz_type = Column(String(50))
    difficulty = Column(String(20))
    question = Column(Text)
    student_answer = Column(Text)
    correct_answer = Column(Text)
    is_correct = Column(Integer, default=0)
    created_at = Column(DateTime, server_default=func.now())


class ChatHistory(Base):
    __tablename__ = "chat_history"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    role = Column(String(20), nullable=False)
    content = Column(Text, nullable=False)
    message_type = Column(String(50), default="text")
    metadata_json = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())


class CourseProgress(Base):
    __tablename__ = "course_progress"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    current_chapter = Column(Integer, default=1)
    current_topic = Column(String(200), default="")
    completed_chapters = Column(JSON, default=list)
    quiz_scores = Column(JSON, default=dict)
    created_at = Column(DateTime, server_default=func.now())
    updated_at = Column(DateTime, server_default=func.now(), onupdate=func.now())


class QARecord(Base):
    __tablename__ = "qa_records"

    id = Column(String(36), primary_key=True)
    student_id = Column(String(36), nullable=False, index=True)
    questions_json = Column(JSON, nullable=False)
    created_at = Column(DateTime, server_default=func.now())
