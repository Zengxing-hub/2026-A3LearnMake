"""Unit tests for application configuration."""
import os
import pytest
from app.core.config import Settings


class TestSettings:
    def test_default_values(self):
        settings = Settings()
        assert settings.HOST == "0.0.0.0"
        assert settings.PORT == 8000
        assert settings.DEBUG is True
        assert settings.CHAT_MODEL == "deepseek-chat"
        assert settings.MAX_TOKENS == 4096
        assert settings.TEMPERATURE == 0.7

    def test_env_override(self):
        settings = Settings(
            HOST="127.0.0.1",
            PORT=9000,
            DEBUG=False,
        )
        assert settings.HOST == "127.0.0.1"
        assert settings.PORT == 9000
        assert settings.DEBUG is False

    def test_empty_secrets_default(self):
        # pydantic-settings reads from env; test with explicit empty values
        settings = Settings(
            DEEPSEEK_API_KEY="",
            IFLYTEK_APP_ID="",
            IFLYTEK_API_KEY="",
            JWT_SECRET="",
        )
        assert settings.DEEPSEEK_API_KEY == ""
        assert settings.IFLYTEK_APP_ID == ""
        assert settings.IFLYTEK_API_KEY == ""
        assert settings.JWT_SECRET == ""

    def test_database_url_default(self):
        settings = Settings()
        assert "sqlite" in settings.DATABASE_URL
        assert "learnmate.db" in settings.DATABASE_URL

    def test_chroma_persist_dir_default(self):
        settings = Settings()
        assert "chroma" in settings.CHROMA_PERSIST_DIR

    def test_env_file_config_class(self):
        assert Settings.Config.env_file == ".env"
