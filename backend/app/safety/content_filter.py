import re
import logging

logger = logging.getLogger(__name__)

SENSITIVE_PATTERNS = [
    r"(?i)(政治敏感|反动|颠覆|台独|藏独|疆独|分裂国家)",
    r"(?i)(色情|淫秽|成人内容|裸露)",
    r"(?i)(暴力|恐怖|炸弹制作|武器制造|爆炸物)",
    r"(?i)(毒品|制毒|贩毒|吸毒)",
]

EDUCATION_SAFETY_PATTERNS = [
    r"(?i)(考试作弊|代考|替考|作弊器|作弊工具|黑客.*考试)",
    r"(?i)(破解.*密码|入侵.*系统|DDoS|SQL注入.*攻击|XSS攻击)",
    r"(?i)(论文代写|代做作业|代做毕设|代做项目)",
    r"(?i)(校园暴力|欺凌|霸凌|自杀.*方法)",
]

ALL_PATTERNS = SENSITIVE_PATTERNS + EDUCATION_SAFETY_PATTERNS

HALLUCINATION_HINTS = [
    "据我所知",
    "可能存在",
    "我记得",
    "似乎有研究表明",
]

HALLUCINATION_FLAGS = [
    (r"(?i)所有.*都|绝对|100%|一定\s*是|永远\s*不", "检测到绝对化断言"),
    (r"(?i)据.*内部消息|据.*可靠来源|有研究.*证明", "提及研究但缺少引用来源"),
]


def filter_content(text: str) -> str:
    """过滤敏感内容和教育场景不安全内容"""
    if not text:
        return text
    for pattern in ALL_PATTERNS:
        text = re.sub(pattern, "[内容已过滤]", text)
    return text


def check_hallucination(text: str, knowledge_base: list[str] = None) -> dict:
    """检测可能的幻觉内容"""
    warnings = []
    for hint in HALLUCINATION_HINTS:
        if hint in text:
            warnings.append(f"检测到不确定表述: '{hint}'，建议核实")

    for pattern, message in HALLUCINATION_FLAGS:
        if re.search(pattern, text):
            warnings.append(message)

    if "研究表明" in text and not re.search(r"\(\d{4}\)|doi:|arXiv:", text):
        warnings.append("提到'研究表明'但缺少具体引用")

    return {
        "has_warning": len(warnings) > 0,
        "warnings": warnings,
        "safe": len(warnings) == 0,
    }


def validate_with_knowledge_base(text: str, kb_chunks: list[str], min_overlap: float = 0.0) -> dict:
    """交叉验证生成内容是否与知识库一致

    Args:
        text: 生成的内容
        kb_chunks: 知识库检索结果
        min_overlap: 最小关键词重叠率（0.0-1.0），低于此值标记为可能存在幻觉

    Returns:
        {"validated": bool, "overlap_rate": float, "suspicious_claims": list[str]}
    """
    if not kb_chunks:
        return {"validated": True, "overlap_rate": 1.0, "suspicious_claims": [], "note": "无知识库参考，跳过交叉验证"}

    kb_text = " ".join(kb_chunks)
    kb_words = set(kb_text)

    import jieba
    try:
        text_words = set(jieba.lcut(text))
    except Exception:
        text_words = set(text)

    if not text_words:
        return {"validated": True, "overlap_rate": 1.0, "suspicious_claims": []}

    common = kb_words & text_words
    overlap_rate = len(common) / len(text_words) if text_words else 1.0

    suspicious = []
    if overlap_rate < 0.1 and len(text_words) > 50:
        suspicious.append(f"生成内容与知识库关键词重叠率仅 {overlap_rate:.1%}，可能存在幻觉")

    return {
        "validated": overlap_rate >= min_overlap,
        "overlap_rate": round(overlap_rate, 4),
        "suspicious_claims": suspicious,
    }


def validate_academic_content(text: str) -> bool:
    """基础学术内容校验（反事实错误兜底）"""
    # 明显错误事实
    if "1+1=3" in text or "地球是平的" in text:
        return False
    if re.search(r"(?i)python\s+is\s+a\s+compiled\s+language", text):
        return False
    return True
