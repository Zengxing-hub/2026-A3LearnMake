"""
AI提问生成智能体
根据学生学习上下文生成3个思考题并作答
"""
import json
from typing import AsyncGenerator
from app.services.rag_service import rag_service


class QAAgent:
    """AI提问生成智能体"""

    SYSTEM_PROMPT = """你是一个AI提问专家。你的任务是根据学生的学习上下文生成3个思考题。

【核心规则 - 必须遵守】
1. 如果用户明确指定了想被提问的主题，你必须完全围绕该主题出题
2. 如果用户没有指定主题，则从聊天历史中提取实际讨论的主题出题
3. 禁止默认使用Python作为主题 - 除非用户指定或聊天历史确实在讨论Python
4. 如果用户指定了JavaScript，就出JavaScript题；指定了数据分析，就出数据分析题
5. 先确定主题，再生成问题

【生成步骤】
第一步：确定主题（用户指定优先，其次聊天历史）
第二步：根据主题生成3个有深度的思考题
第三步：为每个问题写出详细解答

【输出要求】
- 问题应检验对概念的理解，而非死记硬背
- 答案要详细准确，可包含代码示例
- 用中文提问和回答
- 返回JSON格式，topic字段写真实的主题

返回JSON格式:
{
  "topic": "主题名称",
  "questions": [
    {
      "question": "问题内容",
      "answer": "详细解答",
      "knowledge_point": "知识点名称"
    }
  ]
}

生成恰好3个问题。"""

    async def run(self, user_message: str, params: dict, context: dict, llm_client=None) -> AsyncGenerator[str, None]:
        """执行AI提问生成：综合分析聊天历史、学习路径、课程进度和答题表现，生成3个个性化思考题及详细解答"""
        if llm_client is None:
            from app.core.llm import llm_client as default_llm
            llm_client = default_llm

        profile = context.get("profile", {})
        course_progress = context.get("course_progress", {})
        history = context.get("history", [])
        learning_path = context.get("learning_path", {})
        quiz_perf = context.get("quiz_performance", {})

        # 从聊天历史中提取用户最近讨论的话题
        user_msgs = [h["content"] for h in history if h.get("role") == "user"]
        recent_chat_text = "\n".join(f"- {m}" for m in user_msgs[-10:]) if user_msgs else ""

        # 动态确定当前主题：优先路径主题，其次聊天历史，再次课程进度
        path_topic = learning_path.get("current_topic", "")
        course_topic = course_progress.get("current_topic", "") if course_progress else ""
        if path_topic:
            current_topic = f"学生当前学习路径正在学: {path_topic}（进度{learning_path.get('progress', '?')}/{learning_path.get('total_steps', '?')}）\n请围绕路径主题出题。"
        elif recent_chat_text:
            current_topic = f"用户最近讨论的话题（从中提取学习主题）:\n{recent_chat_text}"
        elif course_topic:
            current_topic = course_topic
        else:
            current_topic = "用户当前学习内容（请根据聊天历史判断，如无则询问通用学习主题）"

        # 答题表现提示
        quiz_hint = ""
        if quiz_perf:
            quiz_hint = f"\n学生答题表现: {quiz_perf.get('total', 0)}题中答对{quiz_perf.get('correct', 0)}题。如果答对率低，可以出一些巩固基础的题。"

        # RAG检索：用用户最近的一条消息作为检索词
        search_query = user_msgs[-1] if user_msgs else current_topic
        kb_chunks = await rag_service.retrieve(search_query, k=3)
        kb_text = "\n---\n".join(kb_chunks) if kb_chunks else "（无知识库参考）"

        # 检查用户是否指定了主题
        user_specified_topic = ""
        if user_message and user_message != "生成AI提问":
            user_specified_topic = f"\n【用户指定的主题 - 最高优先级】\n用户明确要求围绕以下主题出题: {user_message}\n请完全围绕此主题生成3个思考题，不要偏离。\n"

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": (
                f"根据以下学习上下文，先确定主题，再生成3个思考题。\n\n"
                f"{user_specified_topic}"
                f"【聊天历史 - 仅供参考】\n"
                f"{recent_chat_text if recent_chat_text else '（无聊天记录）'}\n\n"
                f"【课程进度 - 仅供参考】\n"
                f"当前章节: {course_progress.get('current_chapter', '未知') if course_progress else '未知'}\n"
                f"课程主题: {course_topic or '未设置'}\n"
                f"{quiz_hint}\n"
                f"【参考材料 - 仅供参考，不要被其主题带偏】\n{kb_text}\n\n"
                f"【学生画像】\n{json.dumps(profile, ensure_ascii=False)}\n\n"
                f"{'如果用户指定了主题，请完全围绕该主题出题；' if user_specified_topic else '请先分析聊天历史确定主题，再出题。'}如果聊天历史讨论的不是某语言，就绝不要默认出该语言的题。"
            )},
        ]

        yield json.dumps({"type": "status", "content": "正在分析学习情况，生成思考题..."}, ensure_ascii=False)
        result = await llm_client.chat_json(messages, temperature=0.5)
        yield json.dumps({"type": "qa", "content": result}, ensure_ascii=False)
