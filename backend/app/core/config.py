from pydantic_settings import BaseSettings
from typing import Optional


class Settings(BaseSettings):
    # DeepSeek
    DEEPSEEK_API_KEY: str = ""
    DEEPSEEK_BASE_URL: str = "https://api.deepseek.com/v1"

    # 讯飞星火
    IFLYTEK_APP_ID: str = ""
    IFLYTEK_API_KEY: str = ""
    IFLYTEK_API_SECRET: str = ""
    IFLYTEK_SPARK_URL: str = "https://spark-api-open.xf-yun.com/x2"

    # 数据库（默认 SQLite 兜底，生产通过 .env 覆盖为 MySQL）
    DATABASE_URL: str = "sqlite+aiosqlite:///./data/learnmate.db"

    # 向量库
    CHROMA_PERSIST_DIR: str = "./data/chroma"

    # 服务
    HOST: str = "0.0.0.0"
    PORT: int = 8000
    DEBUG: bool = True

    # JWT
    JWT_SECRET: str = ""

    # 模型配置
    CHAT_MODEL: str = "deepseek-chat"
    MAX_TOKENS: int = 4096
    TEMPERATURE: float = 0.7

    class Config:
        env_file = ".env"


settings = Settings()
