"""知识库管理API"""
import os
from fastapi import APIRouter, UploadFile, File
from app.services.rag_service import rag_service

router = APIRouter()

KB_DIR = "./knowledge_base"  # 知识库文件存储目录


@router.get("/list")
async def list_knowledge():
    """列出知识库目录下所有 .md / .txt 文件，含文件名、大小和相对路径"""
    os.makedirs(KB_DIR, exist_ok=True)
    files = []
    if os.path.exists(KB_DIR):
        for root, _, filenames in os.walk(KB_DIR):
            for f in filenames:
                if f.endswith((".md", ".txt")):
                    path = os.path.join(root, f)
                    size = os.path.getsize(path)
                    files.append({
                        "name": f,
                        "size": size,
                        "path": os.path.relpath(path, KB_DIR),
                    })
    return {"files": files, "total": len(files)}


@router.post("/upload")
async def upload_knowledge(file: UploadFile = File(...)):
    """上传 .md / .txt 知识库文件，保存到 knowledge_base 目录，仅允许文件名安全的文件"""
    if not file.filename.endswith((".md", ".txt")):
        return {"error": "仅支持 .md 和 .txt 文件"}
    safe_name = os.path.basename(file.filename)
    os.makedirs(KB_DIR, exist_ok=True)
    content = await file.read()
    filepath = os.path.join(KB_DIR, safe_name)
    with open(filepath, "wb") as f:
        f.write(content)
    return {"filename": safe_name, "size": len(content), "status": "uploaded"}


@router.post("/rebuild")
async def rebuild_knowledge():
    """触发 RAG 服务的向量索引重建，使新上传的文件可被检索"""
    try:
        rag_service.rebuild()
        return {"status": "ok", "message": "向量索引已重建"}
    except Exception as e:
        return {"status": "error", "message": str(e)}


@router.get("/detail/{filename:path}")
async def get_knowledge_detail(filename: str):
    """获取知识库文件内容（含路径穿越安全检查）"""
    abs_kb = os.path.abspath(KB_DIR)
    filepath = os.path.normpath(os.path.join(KB_DIR, filename))
    if not os.path.exists(filepath):
        return {"error": "文件不存在"}
    if not os.path.abspath(filepath).startswith(abs_kb):
        return {"error": "非法路径"}
    with open(filepath, "r", encoding="utf-8") as f:
        content = f.read()
    return {
        "filename": filename,
        "size": len(content),
        "content": content,
    }


@router.delete("/delete/{filename:path}")
async def delete_knowledge(filename: str):
    """删除知识库文件（含路径穿越安全检查）"""
    abs_kb = os.path.abspath(KB_DIR)
    filepath = os.path.normpath(os.path.join(KB_DIR, filename))
    if not os.path.exists(filepath):
        return {"error": "文件不存在"}
    if not os.path.abspath(filepath).startswith(abs_kb):
        return {"error": "非法路径"}
    os.remove(filepath)
    return {"status": "deleted", "filename": filename}
