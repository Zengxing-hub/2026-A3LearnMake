"""科大讯飞星火大模型接入 — HTTP OpenAI 兼容接口

封装讯飞星火 Spark API 的 HTTP OpenAI 兼容接口，提供与 LLMClient 一致的调用方式。
"""
from typing import AsyncGenerator

from openai import AsyncOpenAI

from app.core.config import settings


class SparkLLMClient:
    """讯飞星火大模型客户端（HTTP OpenAI 兼容），接口与 LLMClient 对齐"""

    def __init__(self):
        """初始化客户端；若 API 密钥未配置或为占位值则标记为不可用"""
        self.api_key = settings.IFLYTEK_API_KEY
        self.api_secret = settings.IFLYTEK_API_SECRET
        self.base_url = settings.IFLYTEK_SPARK_URL
        # 判断是否有效配置（排除空值和示例占位值）
        self.enabled = bool(
            self.api_key
            and self.api_secret
            and "your-" not in self.api_key
        )

        if self.enabled:
            # Spark HTTP API 使用 "{api_key}:{api_secret}" 作为 Bearer token
            self.client = AsyncOpenAI(
                api_key=f"{self.api_key}:{self.api_secret}",
                base_url=self.base_url,
            )

    async def chat(self, messages: list[dict], temperature: float = 0.5) -> str:
        """普通对话：向星火模型发送消息列表并获取回复"""
        if not self.enabled:
            return ""
        # X2 端点忽略 model 参数，传任意值即可
        resp = await self.client.chat.completions.create(
            model="spark-x",
            messages=messages,
            max_tokens=4096,
            temperature=temperature,
        )
        return resp.choices[0].message.content

    async def chat_stream(
        self, messages: list[dict], temperature: float = 0.5
    ) -> AsyncGenerator[str, None]:
        """流式输出：逐 token 返回星火模型回复内容（用于 SSE）"""
        if not self.enabled:
            return
        stream = await self.client.chat.completions.create(
            model="spark-x",
            messages=messages,
            max_tokens=4096,
            temperature=temperature,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    async def chat_json(self, messages: list[dict], temperature: float = 0.3) -> str:
        """JSON 模式：强制星火模型输出合法 JSON 对象"""
        if not self.enabled:
            return "{}"
        resp = await self.client.chat.completions.create(
            model="spark-x",
            messages=messages,
            max_tokens=4096,
            temperature=temperature,
            response_format={"type": "json_object"},
        )
        return resp.choices[0].message.content


# 全局单例
spark_client = SparkLLMClient()
