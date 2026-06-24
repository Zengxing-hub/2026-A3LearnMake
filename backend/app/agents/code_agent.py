"""
代码实操智能体
功能2.4: 生成代码类实操案例
"""
import json
from typing import AsyncGenerator
from app.services.rag_service import rag_service
from app.safety.content_filter import filter_content


class CodeAgent:
    """代码实操案例生成智能体"""

    SYSTEM_PROMPT = """你是LearnMate的代码实操教学专家。
根据课程主题和学生画像，生成可运行的代码实操案例。

要求：
1. 代码必须完整可运行（Python优先）
2. 包含详细中文注释
3. 从简单到复杂，分步骤展示
4. 包含运行结果预期
5. 针对学生薄弱环节增加注释说明

输出Markdown格式，结构如下：
## 实操案例：标题
### 背景说明
### 环境准备
### 步骤1：...
```python
代码
```
### 运行结果
### 知识点总结
### 拓展练习"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行代码实操生成：结合RAG检索和学生画像，流式生成带中文注释的完整可运行代码案例"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = context.get("profile", {})
        topic = params.get("topic", user_message)

        # RAG检索
        kb_chunks = await rag_service.retrieve(topic, k=2)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（无知识库参考）"

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"主题: {topic}\n知识库参考:\n{kb_text}\n学生画像: {json.dumps(profile, ensure_ascii=False)}"},
        ]

        async for chunk in llm_client.chat_stream(messages, temperature=0.3):
            yield json.dumps({"type": "code", "content": filter_content(chunk)}, ensure_ascii=False)
