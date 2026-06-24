"""
思维导图生成智能体
功能2.2: 生成知识点思维导图（Mermaid格式）
"""
import json
from typing import AsyncGenerator
from app.services.rag_service import rag_service


class MindmapAgent:
    """思维导图生成智能体"""

    SYSTEM_PROMPT = """你是LearnMate的思维导图生成专家。
根据课程主题、知识库内容和学生画像，生成Mermaid格式的思维导图。

要求：
1. 使用 mermaid mindmap 语法
2. 层次清晰，主节点 → 分支 → 子节点
3. 如果知识库有相关内容，基于知识库内容生成节点，不要编造不存在的概念
4. 根据学生薄弱环节增加详细分支
5. 3-4层深度，每个分支3-5个子节点

输出格式:
```mermaid
mindmap
  root((主题))
    分支1
      子节点1
      子节点2
    分支2
      子节点1
```

只输出mermaid代码块，不要其他内容。"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行思维导图生成：RAG检索知识库后，调用LLM生成Mermaid格式的个性化思维导图"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = context.get("profile", {})
        topic = params.get("topic", user_message)

        # RAG检索知识库
        kb_chunks = await rag_service.retrieve(topic, k=3)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（无知识库参考，请基于通用知识生成）"

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"主题: {topic}\n知识库参考:\n{kb_text}\n学生画像: {json.dumps(profile, ensure_ascii=False)}"},
        ]

        result = await llm_client.chat(messages, temperature=0.4)
        yield json.dumps({"type": "mindmap", "content": result}, ensure_ascii=False)
