"""
画像构建智能体
功能1: 对话式学习画像自主构建（6维度）
维度: 知识基础 / 认知风格 / 学习偏好 / 易错点 / 学习目标 / 时间节奏
"""
import json
from typing import AsyncGenerator
class ProfileAgent:
    """学生画像智能体"""

    SYSTEM_PROMPT = """你是LearnMate的学生画像分析专家。
你的任务是通过自然对话，提取学生的6个维度信息：

1. knowledge_base: 知识基础（当前掌握的知识点、薄弱环节）
2. cognitive_style: 认知风格（视觉型/听觉型/实践型/阅读型）
3. learning_preference: 学习偏好（喜欢什么类型的学习资源）
4. error_patterns: 易错点（经常犯的错误类型）
5. learning_goal: 学习目标（考研/就业/竞赛/兴趣）
6. time_rhythm: 时间节奏（每天可投入的学习时间和时段）

通过对话逐步收集信息，不要一次问太多。
每次对话后更新画像JSON。
返回格式:
{
  "reply": "你的回复内容",
  "profile": {
    "knowledge_base": "...",
    "cognitive_style": "...",
    "learning_preference": "...",
    "error_patterns": "...",
    "learning_goal": "...",
    "time_rhythm": "..."
  },
  "completeness": 0.0-1.0,
  "missing_dims": ["还没收集到的维度"]
}"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行画像分析：接收用户消息，调用LLM更新6维画像，流式返回对话内容和画像更新"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        current_profile = context.get("profile", {})

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"用户消息: {user_message}\n当前画像: {json.dumps(current_profile, ensure_ascii=False)}"},
        ]

        result = await llm_client.chat_json(messages, temperature=0.5)
        try:
            data = json.loads(result)
        except json.JSONDecodeError:
            data = {"reply": "抱歉，我暂时无法分析你的信息，请再说一遍？", "profile": current_profile, "completeness": 0.0, "missing_dims": []}

        # 流式返回对话内容
        reply = data.get("reply", "")
        # 逐片段（每20字符）流式返回，模拟打字机效果提升前端展示体验
        for i in range(0, len(reply), 20):
            yield json.dumps({"type": "text", "content": reply[i:i+20]}, ensure_ascii=False)

        # 返回更新后的画像
        yield json.dumps({
            "type": "profile_update",
            "profile": data.get("profile", {}),
            "completeness": data.get("completeness", 0),
            "missing_dims": data.get("missing_dims", []),
        }, ensure_ascii=False)
