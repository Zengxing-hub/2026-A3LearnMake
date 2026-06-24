"""
题库生成智能体
功能2.3: 生成不同类型练习题目
"""
import json
from typing import AsyncGenerator
from app.services.rag_service import rag_service
from app.safety.content_filter import filter_content


class QuizAgent:
    """题库生成智能体"""

    SYSTEM_PROMPT = """你是LearnMate的题库生成专家。
根据学生的对话历史、学习画像和薄弱知识点，生成高度个性化的练习题。

核心原则：
- 题目必须基于学生最近在对话中学习的具体内容，不要生成泛泛而谈的基础题
- 根据学生的画像（知识基础、认知风格、学习目标）调整难度和出题角度
- 如果学生是考研方向，出考研风格的题；如果是工程实践方向，出实际应用场景题
- 题目要从学生的对话上下文中自然引出，让学生感觉"这题就是为我出的"

生成以下类型题目（均匀分布）：
1. 选择题 — 基于对话中讨论过的具体知识点设计陷阱选项
2. 填空题 — 考察对话中涉及的核心概念、关键术语
3. 简答题 — 基于对话内容的深度理解题
4. 应用题 — 将对话中的知识点应用到实际场景

返回JSON格式:
{
  "quizzes": [
    {
      "type": "选择/填空/简答/应用",
      "difficulty": "简单/中等/困难",
      "question": "题目内容（与对话相关，不是泛泛的基础语法题）",
      "options": ["A. ...", "B. ..."],
      "answer": "正确答案",
      "explanation": "解析说明",
      "related_weakness": "关联知识点"
    }
  ]
}

根据学生画像中的易错点和薄弱环节，有针对性地设计陷阱选项。
根据学生的认知风格调整题目表达方式（视觉型→多对比、实践型→场景化、阅读型→理论深入）。"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行题目生成：结合RAG检索和学生画像，分四种题型（选择/填空/简答/应用）生成个性化练习题并流式返回"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = context.get("profile", {})
        topic = params.get("topic", user_message)

        # RAG检索
        kb_chunks = await rag_service.retrieve(topic, k=3)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（无知识库参考）"

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"主题: {topic}\n知识库参考:\n{kb_text}\n学生画像: {json.dumps(profile, ensure_ascii=False)}"},
        ]

        yield json.dumps({"type": "status", "content": "正在生成个性化练习题..."}, ensure_ascii=False)
        result = await llm_client.chat_json(messages, temperature=0.5)
        result = filter_content(result)
        yield json.dumps({"type": "quiz", "content": result}, ensure_ascii=False)

    async def generate_targeted(
        self,
        topic: str,
        weak_topics: list[str] = None,
        profile: dict = None,
        chat_context: str = "",
        path_context: str = "",
        question_count: int = 8,
        llm_client=None,
    ) -> dict:
        """为评估页面生成针对性练习题（基于薄弱知识点+对话历史+学习路径）

        Args:
            topic: 题目主题
            weak_topics: 薄弱知识点列表，重点针对这些内容出题
            profile: 学生画像字典
            chat_context: 近期对话历史，用于个性化出题
            path_context: 当前学习路径信息
            question_count: 生成题目总数（默认8题，分4种题型）
            llm_client: LLM客户端实例

        Returns:
            包含 quizzes 数组的字典
        """
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = profile or {}

        weak_hint = ""
        if weak_topics:
            weak_hint = f"\n学生薄弱知识点（重点针对这些出题）: {', '.join(weak_topics)}"

        # RAG检索
        kb_chunks = await rag_service.retrieve(topic, k=3)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（无知识库参考）"

        # Build profile summary for prompt
        profile_parts = []
        if profile.get("knowledge_base"):
            profile_parts.append(f"知识基础: {profile['knowledge_base']}")
        if profile.get("cognitive_style"):
            profile_parts.append(f"认知风格: {profile['cognitive_style']}")
        if profile.get("learning_goal"):
            profile_parts.append(f"学习目标: {profile['learning_goal']}")
        if profile.get("learning_preference"):
            profile_parts.append(f"学习偏好: {profile['learning_preference']}")
        profile_summary = "\n".join(profile_parts) if profile_parts else "暂无画像"

        chat_hint = ""
        if chat_context:
            chat_hint = f"""\n学生最近的对话记录（这是出题的核心依据！题目必须与对话中讨论的具体内容相关）:
{chat_context}"""

        path_hint = ""
        if path_context:
            path_hint = f"\n学生当前学习路径: {path_context}\n请围绕学生正在学习的路径内容出题。"

        per_type = max(1, question_count // 4)

        prompt = f"""主题: {topic}{weak_hint}{path_hint}{chat_hint}
知识库参考:
{kb_text}
学生画像:
{profile_summary}

重要：题目必须基于学生对话中讨论的具体知识点，不要出泛泛的基础语法题。
例如：如果学生在学数据库索引，就出B+树、哈希索引相关题；如果在学Python函数式编程，就出闭包、装饰器相关题。
根据学生的认知风格和学习目标调整出题角度和难度。

每种类型（选择/填空/简答/应用）恰好生成{per_type}题，共{per_type * 4}题。"""

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ]

        try:
            result = await llm_client.chat_json(messages, temperature=0.7)
            data = json.loads(result)
            # Filter quiz content for safety
            if "quizzes" in data:
                for q in data["quizzes"]:
                    for field in ("question", "answer", "explanation"):
                        if field in q and isinstance(q[field], str):
                            q[field] = filter_content(q[field])
                    if "options" in q and isinstance(q["options"], list):
                        q["options"] = [filter_content(o) if isinstance(o, str) else o for o in q["options"]]
            return data
        except Exception:
            return {"quizzes": []}
