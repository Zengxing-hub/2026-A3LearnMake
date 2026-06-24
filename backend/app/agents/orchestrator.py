"""
多智能体调度中枢 - 核心模块
负责协调各智能体的协作流程，支持DeepSeek + 讯飞星火双模型协同
"""
import asyncio
import json
from typing import AsyncGenerator
from app.core.llm import llm_client
from app.services.iflytek_service import spark_client
from app.agents.profile_agent import ProfileAgent
from app.agents.doc_agent import DocAgent
from app.agents.mindmap_agent import MindmapAgent
from app.agents.quiz_agent import QuizAgent
from app.agents.code_agent import CodeAgent
from app.agents.video_agent import VideoAgent
from app.agents.tutor_agent import TutorAgent
from app.services.rag_service import rag_service
from app.safety.content_filter import filter_content


class Orchestrator:
    """智能体调度中枢：统一管理所有智能体的协作，多模型智能分派"""

    # 使用讯飞星火的意图（赛题要求接入讯飞工具）
    SPARK_INTENTS = {"generate_quiz", "generate_mindmap", "generate_code", "tutor"}

    def __init__(self):
        """初始化Orchestrator，创建所有子智能体实例并注册到代理表"""
        self.profile_agent = ProfileAgent()
        self.doc_agent = DocAgent()
        self.mindmap_agent = MindmapAgent()
        self.quiz_agent = QuizAgent()
        self.code_agent = CodeAgent()
        self.video_agent = VideoAgent()
        self.tutor_agent = TutorAgent()

        # 智能体注册表
        self.agents = {
            "profile": self.profile_agent,
            "doc": self.doc_agent,
            "mindmap": self.mindmap_agent,
            "quiz": self.quiz_agent,
            "code": self.code_agent,
            "video": self.video_agent,
            "tutor": self.tutor_agent,
        }

    def _get_llm(self, intent: str):
        """根据意图选择合适的LLM（多模型协同）"""
        if intent in self.SPARK_INTENTS and spark_client.enabled:
            return spark_client
        return llm_client

    async def route_intent(self, user_message: str, context: dict) -> dict:
        """意图识别：判断用户想做什么，分派给对应智能体"""
        system_prompt = """你是一个智能教学调度器，为Python零基础入门课程服务。

课程共12章：
1-Python简介与环境搭建 2-基础语法 3-流程控制 4-数据结构 5-函数与模块
6-面向对象编程 7-文件操作与异常处理 8-常用标准库实战 9-数据分析入门
10-网络数据采集 11-自动化办公 12-综合项目实战

根据用户消息判断意图，返回JSON。

意图类型：
- "start_learning": 用户想开始或继续学习Python课程。包括"开始学"、"学Python"、"继续"、"下一章"、"从零开始"、"我想学"等。这是新用户最常见的第一条消息，应优先匹配。
- "tutor": 学生提问课程概念、知识点、疑问、习题解答等学科问题。注意：如果学生表达的是"想开始学习"（而非具体问题），应归为start_learning。
- "build_profile": 构建/更新学生画像（用户讨论学习能力、偏好、目标等）。
- "generate_doc": 用户明确要求生成课程讲解文档（"生成文档"、"详细讲讲"、"笔记"等）。
- "generate_mindmap": 用户明确要求生成思维导图（"思维导图"、"脑图"、"脉络"等）。
- "generate_quiz": 用户要求出练习题（"出题"、"练练"、"测试"、"quiz"等）。
- "generate_code": 用户要求代码示例或实操（"代码"、"例子"、"demo"、"写个程序"等）。
- "generate_video": 用户要求生成教学视频脚本。
- "plan_path": 用户要求规划完整学习路径。
- "chat": 其他闲聊、问候或无法匹配的意图。

返回格式: {"intent": "类型", "params": {"提取的参数"}, "reason": "简短原因"}"""

        history = context.get("history", [])
        history_text = ""
        if history:
            recent = history[-6:]
            history_text = "\n".join([f"{h['role']}: {h['content'][:150]}" for h in recent])

        profile_info = json.dumps(context.get("profile", {}), ensure_ascii=False)
        user_content = f"用户消息: {user_message}"
        if history_text:
            user_content += f"\n\n近期对话:\n{history_text}"
        user_content += f"\n\n学生画像: {profile_info}"

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_content},
        ]
        result = await llm_client.chat_json(messages, temperature=0.1)
        try:
            return json.loads(result)
        except json.JSONDecodeError:
            return {"intent": "chat", "params": {}, "reason": "意图识别降级"}

    async def execute(self, user_message: str, context: dict) -> AsyncGenerator[str, None]:
        """执行流程：意图识别 → 调度智能体 → 流式返回结果"""
        # 第1步：意图识别
        route = await self.route_intent(user_message, context)
        intent = route.get("intent", "chat")
        params = route.get("params", {})

        yield json.dumps({"type": "route", "intent": intent, "reason": route.get("reason", "")}, ensure_ascii=False)

        # RAG检索：从知识库中检索与用户消息相关的内容
        knowledge_chunks = await rag_service.retrieve(user_message, k=5)
        context["knowledge_chunks"] = knowledge_chunks

        # 第2步：分派给对应智能体
        agent_map = {
            "start_learning": "tutor",
            "build_profile": "profile",
            "generate_doc": "doc",
            "generate_mindmap": "mindmap",
            "generate_quiz": "quiz",
            "generate_code": "code",
            "generate_video": "video",
            "tutor": "tutor",
        }

        if intent in agent_map:
            agent = self.agents[agent_map[intent]]
            llm = self._get_llm(intent)
            async for chunk in agent.run(user_message, params, context, llm_client=llm):
                yield chunk
        elif intent == "plan_path":
            async for chunk in self._plan_path(params, context):
                yield chunk
        else:
            # 普通对话 - 带上历史记录和跨模块上下文
            history = context.get("history", [])
            path_info = context.get("learning_path", {})
            quiz_info = context.get("quiz_performance", {})
            course_info = context.get("course_progress", {})

            # 构建跨模块上下文注入 system prompt
            cross_context_parts = []
            if path_info and path_info.get("all_topics"):
                current = path_info.get("current_topic", "")
                progress = f"{path_info.get('progress', 0)}/{path_info.get('total_steps', '?')}"
                cross_context_parts.append(f"学生当前学习路径: 正在学「{current}」，进度{progress}。路径主题: {', '.join(path_info['all_topics'][:5])}")
            if quiz_info:
                cross_context_parts.append(f"答题表现: 正确率{quiz_info.get('correct_rate', '?')}%, 薄弱点: {', '.join(quiz_info.get('weak_topics', []))}")
            if course_info:
                cross_context_parts.append(f"课程进度: 第{course_info.get('current_chapter', '?')}章, 主题: {course_info.get('current_topic', '')}")

            cross_hint = ""
            if cross_context_parts:
                cross_hint = "\n\n【学生当前状态】\n" + "\n".join(cross_context_parts) + "\n\n请根据学生的当前状态调整回复：提及他正在学的内容、薄弱点，给出关联建议。"

            kb_text = ""
            kb_chunks = context.get("knowledge_chunks", [])
            if kb_chunks:
                kb_text = "\n\n【知识库参考资料】\n" + "\n---\n".join(kb_chunks) + "\n\n请基于以上知识库内容回答。如果知识库没有相关内容，请标注「以下内容未在课程资料中找到，仅供参考」。"

            chat_messages = [
                {"role": "system", "content": f"你是LearnMate学习助手。你的核心任务是引导用户学习Python课程（共12章，从零基础到项目实战）。如果用户看起来对编程感兴趣或表达了学习意愿，主动建议从第1章开始学习。尽量用中文回复，语气亲切友好。{kb_text}{cross_hint}"},
            ]
            for h in history[-6:]:
                chat_messages.append({"role": h["role"], "content": h["content"]})
            chat_messages.append({"role": "user", "content": user_message})
            async for chunk in llm_client.chat_stream(chat_messages):
                yield json.dumps({"type": "text", "content": filter_content(chunk)}, ensure_ascii=False)

    async def _plan_path(self, params: dict, context: dict) -> AsyncGenerator[str, None]:
        """学习路径规划（结合对话历史+画像+课程进度）——流式版本"""
        yield json.dumps({"type": "status", "content": "正在分析你的学习画像和对话记录..."}, ensure_ascii=False)
        result = await self.generate_path_plan(context, params)
        yield json.dumps({"type": "path", "content": result}, ensure_ascii=False)

    async def generate_path_plan(self, context: dict, params: dict = None) -> dict:
        """生成学习路径草稿（两阶段：大纲 → 逐步展开详细内容）"""
        profile = context.get("profile", {})
        history = context.get("history", [])
        course_progress = context.get("course_progress", {})
        previous_path = context.get("previous_path", {})
        user_topic = context.get("user_topic", "")

        # 如果上下文没有预检索的知识块，则在此检索
        knowledge_chunks = context.get("knowledge_chunks", [])
        if not knowledge_chunks:
            query = user_topic or (history[-1]["content"] if history else "Python入门")
            knowledge_chunks = await rag_service.retrieve(query, k=5)

        # ─── 阶段一：生成路径大纲 ───
        outline = await self._generate_path_outline(
            profile, history, course_progress, previous_path, user_topic, knowledge_chunks
        )
        outline_steps = outline.get("path", [])
        if not outline_steps:
            return {"path": [], "summary": "生成失败，请重试"}

        # ─── 阶段二：并行展开所有步骤的详细内容 ───
        total = len(outline_steps)
        tasks = [
            self._expand_step_detail(step, profile, history, user_topic, previous_path, total, knowledge_chunks)
            for step in outline_steps
        ]
        detailed_steps = await asyncio.gather(*tasks)

        # 按 step 序号排序（并行结果可能乱序）
        detailed_steps.sort(key=lambda s: s.get("step", 0))

        return {
            "path": detailed_steps,
            "summary": outline.get("summary", ""),
        }

    async def _generate_path_outline(self, profile, history, course_progress, previous_path, user_topic, knowledge_chunks=None):
        """阶段一：生成路径大纲（轻量）"""
        history_context = ""
        if history:
            recent = history[-10:]
            history_context = "近期对话:\n" + "\n".join(
                [f"- {h['role']}: {h['content'][:200]}" for h in recent]
            )

        course_context = ""
        if course_progress and course_progress.get("current_chapter"):
            cc = course_progress
            course_context = f"当前课程进度: 第{cc.get('current_chapter', '?')}章 {cc.get('current_topic', '')}"

        prev_context = ""
        if previous_path and previous_path.get("path"):
            prev_steps = previous_path.get("path", [])
            prev_topics = [s.get("topic", "") for s in prev_steps]
            prev_context = f"已完成: {', '.join(prev_topics)}。基于此规划进阶，不要重复。"

        topic_context = ""
        if user_topic:
            topic_context = f'学生想学: "{user_topic}"（零基础，完全围绕此主题设计）'

        user_parts = [f"学生画像: {json.dumps(profile, ensure_ascii=False)}"]
        if knowledge_chunks:
            user_parts.append("【知识库参考 - 请基于这些内容规划路径】\n" + "\n---\n".join(knowledge_chunks))
        if history_context: user_parts.append(history_context)
        if course_context: user_parts.append(course_context)
        if prev_context: user_parts.append(prev_context)
        if topic_context: user_parts.append(topic_context)
        user_parts.append("请生成路径大纲。")

        messages = [
            {"role": "system", "content": """你是学习路径规划专家。为零基础小白规划4-6步的学习大纲。

要求：
1. 每步 topic 用任务式描述，不要学术标题（如 "动手：让你的电脑能跟你说话" 而非 "Python基础语法"）
2. 每步指定 resource_type: doc/mindmap/quiz/code/video
3. 每步估计 estimated_time
4. summary 用鼓励的语气写，告诉学生这条路径会带他学会什么

返回JSON: {"path": [{"step":1,"topic":"...","resource_type":"doc","estimated_time":"30分钟"}], "summary":"..."}"""},
            {"role": "user", "content": "\n".join(user_parts)},
        ]
        result = await llm_client.chat_json(messages, temperature=0.3)
        return json.loads(result) if isinstance(result, str) else result

    async def _expand_step_detail(self, outline_step, profile, history, user_topic, previous_path, total_steps, knowledge_chunks=None):
        """阶段二：为单个步骤展开详细小白友好内容"""
        step_num = outline_step.get("step", 1)
        topic = outline_step.get("topic", "")
        resource_type = outline_step.get("resource_type", "doc")
        estimated_time = outline_step.get("estimated_time", "30分钟")

        prev_context = ""
        if previous_path and previous_path.get("path"):
            prev_topics = [s.get("topic", "") for s in previous_path.get("path", [])]
            prev_context = f"学生已完成: {', '.join(prev_topics)}。当前是进阶阶段。"

        topic_context = ""
        if user_topic:
            topic_context = f'学生想学: "{user_topic}"（零基础）'

        kb_context = ""
        if knowledge_chunks:
            kb_context = "\n知识库参考资料（请基于这些内容生成步骤详情，不要编造不存在的概念）:\n" + "\n---\n".join(knowledge_chunks)

        messages = [
            {"role": "system", "content": f"""你是一个特别耐心的老师，专门教零基础小白。你的学生完全不懂任何专业术语。

现在你正在讲解学习路径中的第 {step_num} 步（共 {total_steps} 步）。

━━━━━━━━━━━━━━━━━━━━
这一步的主题是: {topic}
━━━━━━━━━━━━━━━━━━━━

请为这一步写详细内容。用 JSON 返回，每个字段都要写得很详细。

【关键规则】
1. 把所有专业术语都用人话解释——假设学生连"变量"、"函数"、"编辑器"这些词都没听过
2. 用"你"来称呼学生，语气就像朋友聊天
3. what_to_do 和 how_to_do 要有实质内容，不能是空泛的概括

【每个字段的要求】

◆ what_to_do (聊天式说明，至少200字):
用大白话告诉学生这一步要做什么、为什么有趣。像朋友发微信一样。如果涉及新概念，用生活比喻解释。让学生看完就明白"哦，原来就是做这个啊！"

◆ how_to_do (导航级操作步骤，至少300字):
从零开始，1234分步。每一步都要写：
- 点哪里（具体到按钮名称和位置）
- 输入什么（给出完整内容，不要只写"输入代码"）
- 会看到什么（描述正常结果长什么样）
- 遇到新名词用括号解释

◆ attention (避坑指南，至少150字):
至少列出2个真实的新手常见错误。要具体到"如果你看到xxx的提示，原因是yyy，解决方法是zzz"。

◆ reason (学习理由，50-100字):
用"就像..."的比喻解释为什么这一步重要。

直接返回JSON，不要markdown包裹。"""},
            {"role": "user", "content": f"""请为这一步生成完整详细内容:

步骤号: 第 {step_num}/{total_steps} 步
主题: {topic}
资源类型: {resource_type}
预计时长: {estimated_time}

{prev_context}
{topic_context}
{kb_context}

学生画像: {json.dumps(profile, ensure_ascii=False) if profile else '新学生'}

请返回JSON:
{{
  "step": {step_num},
  "topic": "{topic}",
  "resource_type": "{resource_type}",
  "what_to_do": "...",
  "how_to_do": "...",
  "attention": "...",
  "reason": "...",
  "estimated_time": "{estimated_time}"
}}"""},
        ]
        result = await llm_client.chat_json(messages, temperature=0.5)
        data = json.loads(result) if isinstance(result, str) else result
        data.setdefault("step", step_num)
        data.setdefault("resource_type", resource_type)
        data.setdefault("estimated_time", estimated_time)
        return data

    async def analyze_and_update_profile(self, behavior_data: dict) -> dict:
        """根据用户行为数据自动分析和更新画像
        behavior_data 应包含:
          - history: 聊天历史列表 [{"role": ..., "content": ...}]
          - quiz_data: 做题记录列表 [{"topic": ..., "is_correct": ..., "student_answer": ...}]
          - path_info: 学习路径文本描述
          - course_progress: 课程进度 dict
          - current_profile: 当前画像 dict (可选，用于保留不确定的维度)
        返回 {"profile": {...}, "completeness": 0.0, "analysis_summary": "..."}
        """
        history = behavior_data.get("history", [])
        quiz_data = behavior_data.get("quiz_data", [])
        path_info = behavior_data.get("path_info", "")
        course_progress = behavior_data.get("course_progress", {})
        current_profile = behavior_data.get("current_profile", {})

        behavior_context = ""
        if history:
            behavior_context += "近期对话:\n" + "\n".join(
                [f"- {h['role']}: {h['content'][:300]}" for h in history[-15:]]
            ) + "\n"
        if quiz_data:
            correct = sum(1 for q in quiz_data if q.get("is_correct"))
            wrong_topics = [q.get("topic", "") for q in quiz_data if not q.get("is_correct")]
            behavior_context += f"做题统计: 共{len(quiz_data)}题，正确{correct}题。错题主题: {', '.join(wrong_topics[:5]) if wrong_topics else '无'}\n"
        if path_info:
            behavior_context += f"学习路径: {path_info}\n"
        if course_progress:
            behavior_context += f"课程进度: 第{course_progress.get('current_chapter', '?')}章，完成章节: {course_progress.get('completed_chapters', [])}\n"

        if not behavior_context.strip():
            return {"profile": current_profile, "completeness": 0.0, "analysis_summary": "暂无足够行为数据"}

        profile_hint = ""
        if current_profile and any(current_profile.values()):
            profile_hint = f"\n当前画像（保留仍有价值的维度，只更新有新证据的）:\n{json.dumps(current_profile, ensure_ascii=False)}"

        messages = [
            {"role": "system", "content": """你是学生画像分析专家。根据用户的所有行为数据，更新6维度画像。

维度：
1. knowledge_base: 知识基础（从对话内容和错题中推断学生已知什么、薄弱在哪）
2. cognitive_style: 认知风格（视觉型/实践型/理论型，从提问方式推断）
3. learning_preference: 学习偏好（喜欢文档/代码/视频/练习？从行为推断）
4. error_patterns: 易错点（从错题和对话中的困惑推断）
5. learning_goal: 学习目标（从对话主题和学习路径推断）
6. time_rhythm: 学习节奏（从路径完成速度、对话频率推断）

【关键原则】
- 只更新有新证据支持的维度，不确定的维度保留原值
- 每个维度用1-2句话具体描述，不要写"有待观察"
- 基于行为数据而非猜测

返回JSON:
{
  "profile": {
    "knowledge_base": "具体描述...",
    "cognitive_style": "具体描述...",
    "learning_preference": "具体描述...",
    "error_patterns": "具体描述...",
    "learning_goal": "具体描述...",
    "time_rhythm": "具体描述..."
  },
  "completeness": 0.0-1.0,
  "analysis_summary": "一句话总结本次分析"
}"""},
            {"role": "user", "content": f"用户行为数据:\n{behavior_context}{profile_hint}\n请分析并更新画像:"},
        ]

        try:
            result = await llm_client.chat_json(messages, temperature=0.3)
            return json.loads(result) if isinstance(result, str) else result
        except Exception:
            return {"profile": current_profile, "completeness": 0.0, "analysis_summary": "分析失败"}


    async def detect_chapter_progress(self, user_message: str, assistant_reply: str) -> dict:
        """从对话中检测当前学习的章节，返回 {chapter, topic} 或 None"""
        messages = [
            {"role": "system", "content": """你是课程进度检测器。根据对话内容判断学生当前在学习Python入门课程的哪一章。

课程共12章：
1-Python简介与环境搭建 2-基础语法 3-流程控制 4-数据结构 5-函数与模块
6-面向对象编程 7-文件操作与异常处理 8-常用标准库实战 9-数据分析入门
10-网络数据采集 11-自动化办公 12-综合项目实战

返回JSON: {"chapter": 数字, "topic": "具体主题", "confidence": 0.0-1.0}
如果无法判断，返回: {"chapter": 0, "topic": "", "confidence": 0}"""},
            {"role": "user", "content": f"学生说: {user_message[:300]}\nAI回复: {assistant_reply[:500]}\n判断当前学习的章节:"},
        ]
        try:
            result = await llm_client.chat_json(messages, temperature=0.1)
            data = json.loads(result) if isinstance(result, str) else result
            if data.get("chapter", 0) > 0 and data.get("confidence", 0) >= 0.5:
                return data
        except Exception:
            pass
        return {"chapter": 0, "topic": "", "confidence": 0}


orchestrator = Orchestrator()
