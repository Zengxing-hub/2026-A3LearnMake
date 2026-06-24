from openai import AsyncOpenAI
from app.core.config import settings
from typing import AsyncGenerator


class LLMClient:
    def __init__(self):
        self.client = AsyncOpenAI(
            api_key=settings.DEEPSEEK_API_KEY,
            base_url=settings.DEEPSEEK_BASE_URL,
        )
        self.model = settings.CHAT_MODEL

    async def chat(self, messages: list[dict], temperature: float = None) -> str:
        resp = await self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            max_tokens=settings.MAX_TOKENS,
            temperature=temperature or settings.TEMPERATURE,
        )
        return resp.choices[0].message.content

    async def chat_stream(
        self, messages: list[dict], temperature: float = None
    ) -> AsyncGenerator[str, None]:
        stream = await self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            max_tokens=settings.MAX_TOKENS,
            temperature=temperature or settings.TEMPERATURE,
            stream=True,
        )
        async for chunk in stream:
            if chunk.choices[0].delta.content:
                yield chunk.choices[0].delta.content

    async def chat_json(self, messages: list[dict], temperature: float = 0.3) -> str:
        resp = await self.client.chat.completions.create(
            model=self.model,
            messages=messages,
            max_tokens=settings.MAX_TOKENS,
            temperature=temperature,
            response_format={"type": "json_object"},
        )
        return resp.choices[0].message.content


llm_client = LLMClient()
