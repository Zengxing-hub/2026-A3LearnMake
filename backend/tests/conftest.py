"""Pytest fixtures for LearnMate backend tests."""
import os
import sys
import uuid
import asyncio
import inspect
from unittest.mock import AsyncMock, patch

import pytest
import pytest_asyncio
from httpx import ASGITransport, AsyncClient
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker


def pytest_collection_modifyitems(items):
    """Auto-mark all async test functions with pytest.mark.asyncio."""
    for item in items:
        if inspect.iscoroutinefunction(item.function):
            item.add_marker(pytest.mark.asyncio)

# Ensure app is importable
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

# ---- Override settings before importing app ----
os.environ["DATABASE_URL"] = "sqlite+aiosqlite:///./data/test_learnmate.db"
os.environ["JWT_SECRET"] = "test-secret-key-for-testing"
os.environ["DEEPSEEK_API_KEY"] = "test-api-key"

from app.core.database import Base, get_db
from app.core.config import settings as app_settings


TEST_DB_URL = "sqlite+aiosqlite:///./data/test_learnmate.db"
TEST_JWT_SECRET = "test-secret-key-for-testing"


@pytest.fixture(scope="session")
def event_loop():
    """Create a session-scoped event loop."""
    loop = asyncio.new_event_loop()
    yield loop
    loop.close()


@pytest_asyncio.fixture(autouse=True)
async def setup_db():
    """Create all tables before each test, drop after."""
    engine = create_async_engine(TEST_DB_URL, echo=False)
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    yield
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.drop_all)
    await engine.dispose()


@pytest_asyncio.fixture
async def db_session():
    """Provide a test database session."""
    engine = create_async_engine(TEST_DB_URL, echo=False)
    test_session = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with test_session() as session:
        yield session
    await engine.dispose()


@pytest.fixture
def app():
    """Create FastAPI app with test DB override."""
    from main import app

    async def override_get_db():
        engine = create_async_engine(TEST_DB_URL, echo=False)
        session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
        async with session_factory() as session:
            yield session
        await engine.dispose()

    app.dependency_overrides[get_db] = override_get_db
    yield app
    app.dependency_overrides.clear()


@pytest_asyncio.fixture
async def async_client(app):
    """Async HTTP client for testing FastAPI endpoints."""
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        yield client


@pytest.fixture
def test_student_id():
    return str(uuid.uuid4())


@pytest.fixture
def test_auth_token(test_student_id):
    """Generate a real JWT token for testing."""
    from app.core.auth import create_token
    from app.core.config import settings
    # Temporarily set the secret to our test value
    original = settings.JWT_SECRET
    settings.JWT_SECRET = TEST_JWT_SECRET
    token = create_token(test_student_id)
    settings.JWT_SECRET = original
    return token
