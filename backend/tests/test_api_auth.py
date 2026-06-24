"""Integration tests for auth API endpoints (register, login, me)."""
import uuid
import pytest
from sqlalchemy import select
from app.models.models import Student


class TestRegister:
    async def test_register_success(self, async_client):
        response = await async_client.post("/api/auth/register", json={
            "username": "newuser",
            "password": "password123",
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert data["username"] == "newuser"
        assert "student_id" in data

    async def test_register_duplicate_username_fails(self, async_client):
        await async_client.post("/api/auth/register", json={
            "username": "dupuser",
            "password": "password123",
        })
        response = await async_client.post("/api/auth/register", json={
            "username": "dupuser",
            "password": "different456",
        })
        assert response.status_code == 400
        assert "已存在" in response.json()["detail"]

    async def test_register_short_username_fails(self, async_client):
        response = await async_client.post("/api/auth/register", json={
            "username": "a",
            "password": "password123",
        })
        assert response.status_code == 400

    async def test_register_short_password_fails(self, async_client):
        response = await async_client.post("/api/auth/register", json={
            "username": "validuser",
            "password": "ab",
        })
        assert response.status_code == 400

    async def test_register_long_username_fails(self, async_client):
        response = await async_client.post("/api/auth/register", json={
            "username": "a" * 51,
            "password": "password123",
        })
        assert response.status_code == 400


class TestLogin:
    async def test_login_success(self, async_client):
        # Register first
        await async_client.post("/api/auth/register", json={
            "username": "loginuser",
            "password": "securepass",
        })
        # Then login
        response = await async_client.post("/api/auth/login", json={
            "username": "loginuser",
            "password": "securepass",
        })
        assert response.status_code == 200
        data = response.json()
        assert "token" in data
        assert data["username"] == "loginuser"

    async def test_login_wrong_password_fails(self, async_client):
        await async_client.post("/api/auth/register", json={
            "username": "wrongpwuser",
            "password": "correctpass",
        })
        response = await async_client.post("/api/auth/login", json={
            "username": "wrongpwuser",
            "password": "wrongpass",
        })
        assert response.status_code == 401

    async def test_login_nonexistent_user_fails(self, async_client):
        response = await async_client.post("/api/auth/login", json={
            "username": "nonexistent",
            "password": "somepass",
        })
        assert response.status_code == 401


class TestMeEndpoint:
    async def test_me_with_valid_token(self, async_client):
        # Register a user
        reg_response = await async_client.post("/api/auth/register", json={
            "username": "meuser",
            "password": "mepassword",
        })
        token = reg_response.json()["token"]

        response = await async_client.get("/api/auth/me", headers={
            "Authorization": f"Bearer {token}",
        })
        assert response.status_code == 200
        data = response.json()
        assert data["username"] == "meuser"

    async def test_me_without_token_returns_401(self, async_client):
        response = await async_client.get("/api/auth/me")
        assert response.status_code == 401

    async def test_me_with_invalid_token_returns_401(self, async_client):
        response = await async_client.get("/api/auth/me", headers={
            "Authorization": "Bearer invalid.token.here",
        })
        assert response.status_code == 401

    async def test_me_with_malformed_header_returns_401(self, async_client):
        response = await async_client.get("/api/auth/me", headers={
            "Authorization": "NotBearer token",
        })
        assert response.status_code == 401
