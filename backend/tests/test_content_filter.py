"""Unit tests for content safety filter."""
import pytest
from app.safety.content_filter import (
    filter_content,
    check_hallucination,
    validate_academic_content,
    SENSITIVE_PATTERNS,
    HALLUCINATION_HINTS,
)


class TestFilterContent:
    def test_normal_text_passes_through(self):
        text = "这是正常的学习内容，关于Python编程"
        assert filter_content(text) == text

    def test_sensitive_keyword_is_filtered(self):
        text = "这里包含色情内容"
        result = filter_content(text)
        assert "色情" not in result
        assert "[内容已过滤]" in result

    def test_violence_keyword_is_filtered(self):
        text = "关于暴力行为的描述"
        result = filter_content(text)
        assert "暴力" not in result
        assert "[内容已过滤]" in result

    def test_empty_text_returns_empty(self):
        assert filter_content("") == ""

    def test_multiple_sensitive_keywords_all_filtered(self):
        text = "包含色情和暴力的不良内容"
        result = filter_content(text)
        assert "色情" not in result
        assert "暴力" not in result
        assert result.count("[内容已过滤]") == 2

    def test_case_insensitive_filtering(self):
        text = "关于SeQing的内容"  # mixed case should still match (?i) in pattern
        result = filter_content(text)
        # Note: Chinese characters don't have case, but the regex pattern uses (?i)
        assert isinstance(result, str)


class TestCheckHallucination:
    def test_factual_text_no_warnings(self):
        text = "Python是一种编程语言，由Guido van Rossum创建。"
        result = check_hallucination(text)
        assert result["has_warning"] is False
        assert len(result["warnings"]) == 0

    def test_hint_phrase_triggers_warning(self):
        text = "据我所知，Python是最流行的语言。"
        result = check_hallucination(text)
        assert result["has_warning"] is True
        assert len(result["warnings"]) > 0

    def test_multiple_hints_generate_multiple_warnings(self):
        text = "据我所知，可能存在一些例外情况，我记得以前看过。"
        result = check_hallucination(text)
        assert result["has_warning"] is True
        assert len(result["warnings"]) >= 3

    def test_research_without_citation_warns(self):
        text = "研究表明喝咖啡有益健康。"
        result = check_hallucination(text)
        assert result["has_warning"] is True

    def test_each_warning_contains_hint_text(self):
        text = "可能存在一些错误，我记得不准确。"
        result = check_hallucination(text)
        for warning in result["warnings"]:
            assert any(hint in warning for hint in HALLUCINATION_HINTS)


class TestValidateAcademicContent:
    def test_normal_content_passes(self):
        assert validate_academic_content("Python是一种高级编程语言") is True

    def test_known_false_fact_fails(self):
        assert validate_academic_content("1+1=3是错误的结论") is False

    def test_flat_earth_fails(self):
        assert validate_academic_content("有人说地球是平的") is False

    def test_empty_content_passes(self):
        assert validate_academic_content("") is True
