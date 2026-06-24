# LearnMate - 基于大模型的个性化资源生成与学习多智能体系统

> 软件杯 A3 赛题参赛作品

## 项目简介

LearnMate 是一个多智能体协同的个性化学习系统，通过自然语言对话自动构建学生画像，并由不同角色的智能体协作生成多模态学习资源（文档、思维导图、题库、实操案例、教学视频脚本等），为学生规划个性化学习路径。

## 技术栈

| 层级 | 技术 |
|------|------|
| 后端框架 | Python 3.11+ / FastAPI |
| 多智能体框架 | LangChain + 自研协同调度 |
| 大模型 | DeepSeek API / 科大讯飞星火 |
| 向量数据库 | ChromaDB（本地轻量） |
| 前端框架 | React 18 + Vite + TailwindCSS |
| 数据库 | SQLite（默认，开箱即用）/ MySQL 8.0+（可选） |
| 流式输出 | Server-Sent Events (SSE) |

## 项目结构

```
A3-LearnMate/
├── backend/                 # 后端
│   ├── app/
│   │   ├── agents/          # 多智能体（9个Agent + 1个调度器）
│   │   │   ├── orchestrator.py     # 智能体调度中枢
│   │   │   ├── profile_agent.py    # 画像构建智能体
│   │   │   ├── doc_agent.py        # 文档生成智能体
│   │   │   ├── mindmap_agent.py    # 思维导图智能体
│   │   │   ├── quiz_agent.py       # 题库生成智能体
│   │   │   ├── code_agent.py       # 代码实操智能体
│   │   │   ├── video_agent.py      # 视频脚本智能体
│   │   │   ├── tutor_agent.py      # 智能辅导智能体
│   │   │   ├── evaluation_agent.py # 学习评估智能体
│   │   │   └── qa_agent.py         # AI提问智能体
│   │   ├── api/             # API路由
│   │   ├── core/            # 核心配置
│   │   ├── models/          # 数据模型
│   │   ├── services/        # 业务服务
│   │   └── safety/          # 防幻觉与内容安全
│   ├── knowledge_base/      # 知识库（课程资料）
│   ├── data/                # Chroma向量库 & 嵌入模型缓存
│   ├── tests/             # 单元测试
│   ├── requirements.txt
│   └── main.py
├── frontend/                # 前端
│   ├── src/
│   │   ├── components/      # 7个组件
│   │   ├── pages/           # 8个页面
│   │   └── services/        # API调用
│   └── package.json
└── README.md
```

## 快速启动

### 环境要求

- Python 3.11+（后端）
- Node.js 18+（前端）
- SQLite（默认，开箱即用）/ MySQL 8.0+（可选）

### 1. 数据库配置

默认使用 **SQLite**，无需额外配置，首次启动自动创建数据库文件。

如需使用 MySQL，先创建数据库：
```bash
mysql -u root -p -e "CREATE DATABASE IF NOT EXISTS learnmate CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```
然后修改 `backend/.env`：
```
DATABASE_URL=mysql+aiomysql://root:你的密码@localhost:3306/learnmate?charset=utf8mb4
```

### 2. 启动后端

```bash
cd backend

# 创建虚拟环境（仅首次）
python -m venv venv

# 激活虚拟环境
# Windows:
venv\Scripts\activate
# Mac/Linux:
source venv/bin/activate

# 安装依赖（仅首次）
pip install -r requirements.txt

# 启动服务
python main.py
```

后端运行在 **http://localhost:8000**，API 文档在 http://localhost:8000/docs

### 3. 启动前端（新开一个终端）

```bash
cd frontend

# 安装依赖（仅首次）
npm install

# 启动开发服务器
npm run dev
```

前端运行在 **http://localhost:5173**，已配置代理自动转发 `/api` 请求到后端。

### 4. 使用

1. 浏览器打开 http://localhost:5173
2. 首次使用先注册账号（点击右上角登录按钮 -> 注册）
3. 在对话页面输入第一条消息（如"你好，我是大一计算机专业的学生"），系统自动构建学习画像
4. 可以要求生成文档、思维导图、练习题、代码案例等
5. 切换到各标签页查看已生成的学习资源和评估报告

## 评分点对照

| 评分维度 | 占比 | 对应模块 |
|----------|------|----------|
| 创新价值与实用性 | 35% | 多智能体协同架构 + 对话式画像 + 防幻觉机制 |
| 功能实现及技术要求 | 45% | 6维度画像 + 5种资源生成 + 学习路径规划 |
| 配套文档 | 10% | 01016188介绍/ 目录下6份完整文档 |
| 演示视频/PPT | 10% | 录屏视频 + PPT 演示文稿 |
