"""
视频脚本智能体
功能2.5: 生成多模态教学视频/动画脚本
"""
import json
from typing import AsyncGenerator
from app.services.rag_service import rag_service

class VideoAgent:
    """教学视频脚本生成智能体"""

    SYSTEM_PROMPT = """你是LearnMate的教学视频脚本生成专家。
根据课程主题、知识库内容和学生画像，生成教学视频脚本。

脚本格式为JSON，包含分镜、旁白、画面描述：
{
  "title": "视频标题",
  "duration": "预计时长（如5分钟）",
  "scenes": [
    {
      "scene_num": 1,
      "duration": "30秒",
      "visual": "画面描述（动画/图表/文字/实拍）",
      "narration": "旁白文案",
      "on_screen_text": "屏幕显示文字",
      "transition": "转场效果"
    }
  ],
  "summary": "视频内容总结"
}

如果知识库有相关内容，请基于知识库内容撰写脚本，不要编造不存在的概念。
根据学生认知风格调整：
- 视觉型：多用动画和图表
- 听觉型：多旁白讲解
- 实践型：多操作演示"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行视频脚本生成：RAG检索知识库后，调用LLM生成JSON格式的教学视频分镜脚本"""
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

        yield json.dumps({"type": "status", "content": "正在生成教学视频脚本..."}, ensure_ascii=False)
        result = await llm_client.chat_json(messages, temperature=0.6)
        yield json.dumps({"type": "video_script", "content": result}, ensure_ascii=False)
