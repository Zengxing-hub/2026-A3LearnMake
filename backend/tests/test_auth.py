"""Unit tests for JWT auth utilities."""
import uuid
import pytest
from app.core.auth import create_token, verify_token, SECRET_KEY, ALGORITHM


class TestCreateToken:
    def test_returns_string_token(self):
        student_id = str(uuid.uuid4())
        token = create_token(student_id)
        assert isinstance(token, str)
        assert len(token) > 0

    def test_token_contains_three_parts(self):
        token = create_token(str(uuid.uuid4()))
        parts = token.split(".")
        assert len(parts) == 3

    def test_different_students_produce_different_tokens(self):
        token_a = create_token(str(uuid.uuid4()))
        token_b = create_token(str(uuid.uuid4()))
        assert token_a != token_b


class TestVerifyToken:
    def test_valid_token_returns_student_id(self):
        student_id = str(uuid.uuid4())
        token = create_token(student_id)
        result = verify_token(token)
        assert result == student_id

    def test_invalid_token_returns_none(self):
        result = verify_token("not.a.valid.token")
        assert result is None

    def test_empty_token_returns_none(self):
        result = verify_token("")
        assert result is None

    def test_none_token_returns_none(self):
        result = verify_token(None)
        assert result is None

    def test_malformed_token_returns_none(self):
        result = verify_token("abc.def")
        assert result is None

    def test_tampered_token_returns_none(self):
        student_id = str(uuid.uuid4())
        token = create_token(student_id)
        tampered = token[:-5] + "XXXXX"
        result = verify_token(tampered)
        assert result is None


class TestRoundTrip:
    def test_create_and_verify_cycle(self):
        for _ in range(3):
            student_id = str(uuid.uuid4())
            token = create_token(student_id)
            verified = verify_token(token)
            assert verified == student_id

    def test_wrong_secret_cannot_verify(self):
        import jwt
        from datetime import datetime, timedelta, timezone

        student_id = str(uuid.uuid4())
        payload = {
            "sub": student_id,
            "iat": datetime.now(timezone.utc),
            "exp": datetime.now(timezone.utc) + timedelta(days=1),
        }
        token = jwt.encode(payload, "wrong-secret", algorithm=ALGORITHM)
        result = verify_token(token)
        assert result is None
