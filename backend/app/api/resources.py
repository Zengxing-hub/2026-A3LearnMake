"""学习资源API"""
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.core.database import get_db
from app.core.auth import require_auth
from app.models.models import Resource

router = APIRouter()


@router.get("/")
async def get_resources(resource_type: str = None, db: AsyncSession = Depends(get_db), student_id: str = Depends(require_auth)):
    """获取当前用户的学习资源列表，可按类型过滤（doc/mindmap/quiz/code/video），内容截取前500字"""
    query = select(Resource).where(Resource.student_id == student_id)
    if resource_type:
        query = query.where(Resource.type == resource_type)
    query = query.order_by(Resource.created_at.desc())

    result = await db.execute(query)
    resources = result.scalars().all()
    return {
        "resources": [
            {
                "id": r.id,
                "type": r.type,
                "topic": r.topic,
                "content": r.content[:500] if r.content else "",
                "created_at": r.created_at.isoformat() if r.created_at else "",
            }
            for r in resources
        ],
        "total": len(resources),
    }


@router.get("/detail/{resource_id}")
async def get_resource_detail(resource_id: str, db: AsyncSession = Depends(get_db)):
    """获取单个资源完整内容，含元数据（无需认证，前端通过资源 ID 直接访问）"""
    result = await db.execute(select(Resource).where(Resource.id == resource_id))
    resource = result.scalar_one_or_none()
    if not resource:
        return {"error": "资源不存在"}
    return {
        "id": resource.id,
        "type": resource.type,
        "topic": resource.topic,
        "content": resource.content,
        "metadata": resource.metadata_json,
        "created_at": resource.created_at.isoformat() if resource.created_at else "",
    }
