"""认证 API — 注册/登录"""
import uuid
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
import bcrypt

from app.core.database import get_db
from app.core.auth import create_token, get_current_student
from app.models.models import Student

router = APIRouter()


class AuthRequest(BaseModel):
    """登录/注册请求体"""
    username: str
    password: str


@router.post("/register")
async def register(req: AuthRequest, db: AsyncSession = Depends(get_db)):
    """注册新用户（校验用户名长度2-50、密码至少4位，用户名不可重复），返回 JWT token"""
    if len(req.username) < 2 or len(req.username) > 50:
        raise HTTPException(400, "用户名长度需要2-50个字符")
    if len(req.password) < 4:
        raise HTTPException(400, "密码至少4个字符")

    existing = await db.execute(
        select(Student).where(Student.username == req.username)
    )
    if existing.scalar_one_or_none():
        raise HTTPException(400, "用户名已存在")

    student = Student(
        id=str(uuid.uuid4()),
        name=req.username,
        username=req.username,
        password_hash=bcrypt.hashpw(req.password.encode(), bcrypt.gensalt()).decode(),
    )
    db.add(student)
    await db.commit()

    token = create_token(student.id)
    return {
        "token": token,
        "student_id": student.id,
        "username": student.username,
    }


@router.post("/login")
async def login(req: AuthRequest, db: AsyncSession = Depends(get_db)):
    """用户名密码登录（bcrypt 验证），返回 JWT token"""
    result = await db.execute(
        select(Student).where(Student.username == req.username)
    )
    student = result.scalar_one_or_none()

    if not student or not student.password_hash:
        raise HTTPException(401, "用户名或密码错误")

    if not bcrypt.checkpw(req.password.encode(), student.password_hash.encode()):
        raise HTTPException(401, "用户名或密码错误")

    token = create_token(student.id)
    return {
        "token": token,
        "student_id": student.id,
        "username": student.username,
    }


@router.get("/me")
async def me(
    db: AsyncSession = Depends(get_db),
    student_id: str | None = Depends(get_current_student),
):
    """获取当前登录用户信息（通过 token 解析 student_id，未登录返回401）"""
    if not student_id:
        raise HTTPException(401, "未登录")

    result = await db.execute(select(Student).where(Student.id == student_id))
    student = result.scalar_one_or_none()
    if not student:
        raise HTTPException(404, "用户不存在")

    return {
        "student_id": student.id,
        "username": student.username,
        "name": student.name,
    }
