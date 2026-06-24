"""学习效果评估Agent — 分析答题记录，生成进步报告"""
import json


class EvaluationAgent:
    """学习效果评估Agent"""

    SYSTEM_PROMPT = """你是LearnMate的学习评估专家。
根据学生的答题记录，分析学习效果并给出建议。

返回JSON格式:
{
  "summary": "整体评估总结（100字以内）",
  "total_questions": 总答题数,
  "correct_rate": 正确率(0-1),
  "by_type": {"选择": {"total": N, "correct": N}, ...},
  "by_difficulty": {"简单": {"total": N, "correct": N}, ...},
  "weak_topics": ["薄弱知识点1", "薄弱知识点2"],
  "strong_topics": ["已掌握知识点1"],
  "improvement": "进步趋势分析",
  "suggestions": ["改进建议1", "改进建议2", "改进建议3"],
  "next_step": "建议下一步学习内容"
}"""

    def analyze(self, records: list[dict]) -> dict:
        """纯统计分析：基于答题记录计算正确率，按题型/难度/知识点分组统计，识别强弱项并生成建议（不依赖LLM）"""
        if not records:
            return {
                "summary": "暂无答题记录，开始你的第一次练习吧！",
                "total_questions": 0,
                "correct_rate": 0,
                "by_type": {},
                "by_difficulty": {},
                "weak_topics": [],
                "strong_topics": [],
                "improvement": "无数据",
                "suggestions": ["开始做题来评估你的学习效果"],
                "next_step": "生成一份练习题试试",
            }

        total = len(records)
        correct = sum(1 for r in records if r.get("is_correct"))
        rate = correct / total if total > 0 else 0

        # 按题型统计
        by_type = {}
        for r in records:
            t = r.get("quiz_type", "未知")
            if t not in by_type:
                by_type[t] = {"total": 0, "correct": 0}
            by_type[t]["total"] += 1
            if r.get("is_correct"):
                by_type[t]["correct"] += 1

        # 按难度统计
        by_difficulty = {}
        for r in records:
            d = r.get("difficulty", "未知")
            if d not in by_difficulty:
                by_difficulty[d] = {"total": 0, "correct": 0}
            by_difficulty[d]["total"] += 1
            if r.get("is_correct"):
                by_difficulty[d]["correct"] += 1

        # 按知识点分组
        by_topic = {}
        for r in records:
            topic = r.get("topic", "未分类")
            if topic not in by_topic:
                by_topic[topic] = {"total": 0, "correct": 0}
            by_topic[topic]["total"] += 1
            if r.get("is_correct"):
                by_topic[topic]["correct"] += 1

        # 正确率低于50%的为薄弱点，高于80%的为已掌握知识点
        weak = [t for t, s in by_topic.items() if s["total"] > 0 and s["correct"] / s["total"] < 0.5]
        strong = [t for t, s in by_topic.items() if s["total"] > 0 and s["correct"] / s["total"] >= 0.8]

        # 生成建议
        suggestions = []
        if not weak:
            suggestions.append("各知识点掌握良好，可以挑战更高难度")
        else:
            suggestions.append(f"重点复习: {'、'.join(weak[:3])}")

        hard_stats = by_difficulty.get("困难", {})
        if hard_stats.get("total", 0) > 0 and hard_stats.get("correct", 0) / hard_stats["total"] < 0.5:
            suggestions.append("难题正确率偏低，建议先巩固基础再挑战难题")

        if by_type.get("填空", {}).get("total", 0) > 0:
            fill_rate = by_type["填空"]["correct"] / by_type["填空"]["total"]
            if fill_rate < 0.5:
                suggestions.append("填空题正确率低，建议加强概念记忆（尝试生成文档复习）")

        if not suggestions:
            suggestions.append("继续当前学习节奏")

        # 进步趋势
        if total < 5:
            improvement = "答题数量较少，多练几题后再看趋势"
        elif rate >= 0.8:
            improvement = "正确率优秀，学习效果显著"
        elif rate >= 0.6:
            improvement = "正确率良好，稳步提升中"
        else:
            improvement = "正确率有待提高，建议针对性复习薄弱知识点"

        # 下一步建议
        if weak:
            next_step = f"建议生成「{weak[0]}」相关文档或思维导图进行复习"
        elif strong:
            next_step = f"「{strong[0]}」已掌握，可以学习更深入的内容"
        else:
            next_step = "从基础知识点开始学习"

        return {
            "summary": f"共答题{total}道，正确{correct}道，正确率{rate:.0%}",
            "total_questions": total,
            "correct_rate": round(rate, 2),
            "by_type": by_type,
            "by_difficulty": by_difficulty,
            "weak_topics": weak,
            "strong_topics": strong,
            "improvement": improvement,
            "suggestions": suggestions,
            "next_step": next_step,
        }

    async def evaluate_with_llm(self, records: list[dict], llm_client, basic: dict = None) -> dict:
        """使用LLM进行深度分析：在统计分析结果基础上，调用LLM生成更智能的评估摘要和学习建议"""
        if basic is None:
            basic = self.analyze(records)

        if len(records) < 3:
            return basic

        quiz_summary = []
        for r in records[-20:]:
            quiz_summary.append({
                "topic": r.get("topic", ""),
                "type": r.get("quiz_type", ""),
                "difficulty": r.get("difficulty", ""),
                "correct": "正确" if r.get("is_correct") else "错误",
                "question": r.get("question", "")[:50],
            })

        messages = [
            {"role": "system", "content": self.SYSTEM_PROMPT},
            {"role": "user", "content": f"答题记录: {json.dumps(quiz_summary, ensure_ascii=False)}\n\n统计分析: {json.dumps(basic, ensure_ascii=False)}"},
        ]

        try:
            result = await llm_client.chat_json(messages, temperature=0.3)
            ai_analysis = json.loads(result)
            basic["ai_analysis"] = ai_analysis.get("summary", "")
            basic["ai_suggestions"] = ai_analysis.get("suggestions", [])
            basic["improvement"] = ai_analysis.get("improvement", basic["improvement"])
            basic["next_step"] = ai_analysis.get("next_step", basic["next_step"])
        except Exception:
            basic["ai_analysis"] = "AI 深度分析暂时不可用"
            basic["ai_suggestions"] = []

        return basic


evaluation_agent = EvaluationAgent()
