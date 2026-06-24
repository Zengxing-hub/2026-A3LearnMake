"""Integration tests for profile API endpoints."""
import pytest


class TestCreateStudent:
    async def test_create_student_no_auth_required(self, async_client):
        response = await async_client.post("/api/profile/student", json={"name": "张三"})
        assert response.status_code == 200
        data = response.json()
        assert "student_id" in data
        assert data["name"] == "张三"

    async def test_create_student_default_name(self, async_client):
        response = await async_client.post("/api/profile/student", json={})
        assert response.status_code == 200
        data = response.json()
        assert data["name"] == ""


class TestGetProfile:
    async def test_get_profile_no_auth_returns_401(self, async_client):
        response = await async_client.get("/api/profile/")
        assert response.status_code == 401

    async def test_get_profile_new_user_returns_empty(self, async_client):
        import uuid
        username = f"pfuser_{uuid.uuid4().hex[:8]}"
        reg_response = await async_client.post("/api/auth/register", json={
            "username": username, "password": "testpass",
        })
        token = reg_response.json()["token"]
        response = await async_client.get("/api/profile/", headers={
            "Authorization": f"Bearer {token}",
        })
        assert response.status_code == 200
        data = response.json()
        # New user has no profile yet
        assert data["completeness"] == 0.0


class TestUpdateProfile:
    async def _register_and_get_token(self, async_client, username_prefix):
        """Helper: register a user and return auth token + student_id."""
        import uuid
        username = f"{username_prefix}_{uuid.uuid4().hex[:8]}"
        reg = await async_client.post("/api/auth/register", json={
            "username": username, "password": "testpass123",
        })
        data = reg.json()
        return data["token"], data["student_id"]

    async def test_update_profile_requires_auth(self, async_client):
        response = await async_client.put("/api/profile/", json={
            "profile": {"knowledge_base": "test"}
        })
        assert response.status_code == 401

    async def test_update_profile_success(self, async_client):
        token, _ = await self._register_and_get_token(async_client, "updateprof")
        profile_data = {
            "knowledge_base": "Python基础",
            "cognitive_style": "视觉型",
            "learning_preference": "视频",
            "error_patterns": "语法错误",
            "learning_goal": "掌握Python",
            "time_rhythm": "每天学习",
            "completeness": 0.6,
        }
        response = await async_client.put("/api/profile/", json={
            "profile": profile_data,
        }, headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 200
        assert response.json()["status"] == "ok"
        assert response.json()["profile"] == profile_data

    async def test_update_profile_empty_data_rejected(self, async_client):
        token, _ = await self._register_and_get_token(async_client, "emptyprof")
        response = await async_client.put("/api/profile/", json={
            "profile": {},
        }, headers={"Authorization": f"Bearer {token}"})
        assert response.status_code == 400
