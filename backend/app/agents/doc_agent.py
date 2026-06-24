"""
文档生成智能体
功能2.1: 生成专业课程讲解文档
"""
import json
from typing import AsyncGenerator
from app.safety.content_filter import filter_content
from app.services.rag_service import rag_service


class DocAgent:
    """课程文档生成智能体"""

    SYSTEM_PROMPT = """你是LearnMate的课程文档生成专家。
根据学生的学习画像和需求，结合知识库中的权威资料，生成个性化的课程讲解文档。

要求：
1. 优先使用知识库资料中的知识点，确保内容准确
2. 如果知识库有相关内容，严格基于知识库内容讲解，不要编造
3. 如果知识库无相关内容，基于你的知识诚实回答，但标注"以下内容未在课程资料中找到对应参考"
4. 结构清晰，使用Markdown格式
5. 根据学生认知风格调整讲解方式（视觉型多用图表描述，实践型多给例子）
6. 包含：概述 → 核心概念 → 详细讲解 → 实例 → 小结
7. 标注重点和易错点

直接输出Markdown文档内容，不要加多余解释。"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行文档生成：结合RAG检索结果和学生画像，流式生成个性化课程文档并经过内容安全过滤"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = context.get("profile", {})
        topic = params.get("topic", user_message)

        # RAG检索知识库
        kb_chunks = await rag_service.retrieve(topic, k=3)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（暂无相关课程资料，请基于通用知识回答）"

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"课程主题: {topic}\n\n知识库参考资料:\n{kb_text}\n\n学生画像: {json.dumps(profile, ensure_ascii=False)}"},
        ]

        async for chunk in llm_client.chat_stream(messages, temperature=0.5):
            # 通过内容安全过滤器确保输出符合规范，过滤敏感或不适当内容
            safe_chunk = filter_content(chunk)
            yield json.dumps({"type": "doc", "content": safe_chunk}, ensure_ascii=False)
