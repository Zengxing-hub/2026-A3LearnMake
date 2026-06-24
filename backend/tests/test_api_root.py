"""Integration tests for root and health endpoints."""
import pytest


class TestRootEndpoint:
    async def test_root_returns_200(self, async_client):
        response = await async_client.get("/")
        assert response.status_code == 200

    async def test_root_returns_json(self, async_client):
        response = await async_client.get("/")
        data = response.json()
        assert data["name"] == "LearnMate API"
        assert data["version"] == "1.0.0"
        assert data["status"] == "running"
        assert "docs" in data

    async def test_health_returns_200(self, async_client):
        response = await async_client.get("/health")
        assert response.status_code == 200

    async def test_health_returns_healthy(self, async_client):
        response = await async_client.get("/health")
        data = response.json()
        assert data["status"] == "healthy"

    async def test_docs_endpoint_accessible(self, async_client):
        response = await async_client.get("/docs")
        assert response.status_code == 200

    async def test_openapi_json_accessible(self, async_client):
        response = await async_client.get("/openapi.json")
        assert response.status_code == 200
        data = response.json()
        assert data["info"]["title"] == "LearnMate API"
        assert "paths" in data
