import uvicorn
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from app.core.config import settings
from app.core.database import init_db
from app.api import chat, profile, resources, path, knowledge, evaluation, auth, course, qa


@asynccontextmanager
async def lifespan(app: FastAPI):
    await init_db()
    print("LearnMate 后端已启动")
    yield
    print("LearnMate 后端已关闭")


app = FastAPI(
    title="LearnMate API",
    description="基于大模型的个性化资源生成与学习多智能体系统",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(chat.router, prefix="/api/chat", tags=["对话"])
app.include_router(profile.router, prefix="/api/profile", tags=["学生画像"])
app.include_router(resources.router, prefix="/api/resources", tags=["学习资源"])
app.include_router(path.router, prefix="/api/path", tags=["学习路径"])
app.include_router(knowledge.router, prefix="/api/knowledge", tags=["知识库"])
app.include_router(evaluation.router, prefix="/api/evaluation", tags=["学习评估"])
app.include_router(auth.router, prefix="/api/auth", tags=["认证"])
app.include_router(course.router, prefix="/api/course", tags=["课程进度"])
app.include_router(qa.router, prefix="/api/qa", tags=["AI提问"])


@app.get("/")
async def root():
    return {
        "name": "LearnMate API",
        "version": "1.0.0",
        "status": "running",
        "docs": "/docs",
    }


@app.get("/health")
async def health():
    return {"status": "healthy"}


if __name__ == "__main__":
    uvicorn.run(
        "main:app",
        host=settings.HOST,
        port=settings.PORT,
        reload=settings.DEBUG,
    )
