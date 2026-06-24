# 第1章 Python简介与环境搭建

## 1.1 什么是Python

Python 是一门**解释型、面向对象**的高级编程语言，由 Guido van Rossum 于 1991 年发布。它的设计哲学是**代码可读性优先**——用最少的代码表达最清晰的逻辑。

Python 的特点：
- **语法简洁**：用缩进代替花括号，代码像读英文
- **动态类型**：变量不需要声明类型，解释器自动推断
- **跨平台**：Windows、macOS、Linux 都能运行
- **生态丰富**：数十万个第三方库覆盖数据分析、Web开发、人工智能等各个领域
- **学习曲线平缓**：一小时内就能写出有用的程序

### Python 的应用领域

| 领域 | 典型用途 | 常用库 |
|------|---------|--------|
| 数据分析 | 数据清洗、统计建模、报表生成 | pandas, numpy, matplotlib |
| Web开发 | 网站后端、API服务 | Django, Flask, FastAPI |
| 人工智能/机器学习 | 模型训练、自然语言处理 | PyTorch, TensorFlow, scikit-learn |
| 自动化运维 | 批量文件处理、系统管理 | os, shutil, paramiko |
| 网络爬虫 | 数据采集、信息监控 | requests, BeautifulSoup, Scrapy |
| 自动化办公 | Excel/Word/PDF处理、邮件发送 | openpyxl, python-docx, smtplib |

> **为什么选Python作为第一门语言？** 因为它让你专注于"解决问题"而不是"理解语法"。你写 `print("Hello")` 就能看到结果，不需要理解编译、内存分配、类型系统这些概念。这种即时反馈对新手至关重要。

## 1.2 安装Python

### Windows 安装

1. 访问 Python 官网：https://www.python.org/downloads/
2. 点击黄色 "Download Python" 按钮（推荐下载最新稳定版，如 3.11 或 3.12）
3. 运行下载的安装程序
4. **关键步骤**：勾选底部的 "Add Python to PATH"（把Python加到系统路径）——这一步非常重要，如果不勾选，后续在命令行中无法直接使用 `python` 命令
5. 点击 "Install Now"
6. 安装完成后，打开**命令提示符**（按 `Win+R`，输入 `cmd`，回车）
7. 输入 `python --version`，如果显示 `Python 3.x.x` 则安装成功

```
C:\Users\你的用户名> python --version
Python 3.11.5
```

### 常见安装问题

**问题1：`python` 命令提示"不是内部或外部命令"**

原因：安装时没有勾选 "Add Python to PATH"。

解决方法：
- 方法A（推荐）：重新运行安装程序，选择 "Modify"，确保勾选 "Add Python to PATH"
- 方法B：手动添加，将 `C:\Users\你的用户名\AppData\Local\Programs\Python\Python311\` 和 `Scripts\` 两个路径加到系统环境变量 PATH 中

**问题2：同时装了Python2和Python3**

使用 `python3` 或 `py -3` 命令来指定Python 3。

### macOS 安装

macOS 通常预装了 Python，但版本较旧。推荐使用 Homebrew 安装：

```bash
brew install python3
```

或者从 python.org 下载 macOS 安装包。

### Linux 安装

大多数 Linux 发行版预装 Python 3：

```bash
# Ubuntu/Debian
sudo apt install python3 python3-pip

# CentOS/RHEL
sudo yum install python3 python3-pip

# 验证
python3 --version
```

## 1.3 选择编程环境

### 方案A：IDLE（Python自带，适合尝鲜）

安装 Python 后，开始菜单里会有 IDLE。打开后可以直接输入代码，按回车执行。适合体验，但不太适合写多行程序。

### 方案B：VS Code（推荐，适合长期学习）

Visual Studio Code 是目前最流行的免费代码编辑器。

**安装步骤**：
1. 下载 VS Code：https://code.visualstudio.com/
2. 安装后打开，点击左侧扩展图标（或按 `Ctrl+Shift+X`）
3. 搜索并安装 "Python" 扩展（微软官方出品）
4. 新建一个文件，保存为 `.py` 后缀
5. VS Code 会自动提示选择 Python 解释器

**VS Code 常用快捷键**：

| 快捷键 | 功能 |
|--------|------|
| Ctrl+S | 保存文件 |
| Ctrl+` | 打开终端 |
| F5 | 运行程序 |
| Ctrl+/ | 注释/取消注释 |
| Ctrl+Shift+P | 命令面板 |

### 方案C：PyCharm（功能强大，稍重）

JetBrains 出品的专业Python IDE，社区版免费。适合大型项目开发，启动速度比VS Code慢一些。

### 方案D：Jupyter Notebook（适合数据分析）

以"单元格"为单位运行代码，每个单元格可以单独执行，特别适合数据分析和学习阶段做实验。安装方式：

```bash
pip install jupyter
jupyter notebook
```

> **新手建议**：先用 VS Code，轻量且够用。学完基础知识后再根据需要探索其他工具。不要在一开始花太多时间纠结工具选择——任何能运行 Python 代码的环境都行。

## 1.4 第一个Python程序

### Hello World

打开 VS Code，新建文件 `hello.py`，输入：

```python
print("Hello, World!")
```

运行方式：
- 方法1：在 VS Code 中按 `F5` 或右上角的运行按钮
- 方法2：在终端中 `python hello.py`

输出：
```
Hello, World!
```

### 让它更个性化

```python
# 这是一个注释——Python 会忽略 # 后面的内容
name = input("请输入你的名字: ")
print(f"你好，{name}！欢迎来到Python的世界。")

age = input("你今年几岁了？ ")
print(f"{age}岁是学习编程的好时候！")
```

运行效果：
```
请输入你的名字: 小明
你好，小明！欢迎来到Python的世界。
你今年几岁了？ 20
20岁是学习编程的好时候！
```

### 代码解释

- `# 这是一个注释`：`#` 后面的内容是注释，不会被运行。注释用来向其他人（包括未来的自己）解释代码
- `name = input(...)`：`input()` 让用户输入文字，`=` 把输入的内容存到 `name` 这个"变量"里
- `f"你好，{name}"`：`f` 前缀表示这是一个"格式化字符串"，花括号 `{}` 里放变量名，Python 会自动替换成变量的值

> **第一个里程碑**：你已经写出了第一个能和用户交互的 Python 程序！这看似简单，但包含了编程的三大核心元素——**输入**（input）、**处理**（变量存储）、**输出**（print）。后面学的所有内容都是这三者的组合与延伸。

## 1.5 pip：Python的包管理器

`pip` 是 Python 的包管理器，用来安装第三方库。安装 Python 时已经自带了 pip。

### 基本用法

```bash
# 安装包
pip install 包名

# 例如安装数据分析和爬虫常用库
pip install pandas numpy requests beautifulsoup4

# 查看已安装的包
pip list

# 卸载包
pip uninstall 包名
```

### pip 常见问题

**问题：`pip` 不是内部命令**

解决：同样是因为没加到 PATH，参考 1.2 节的解决方案。也可以使用 `python -m pip install 包名` 代替。

**问题：下载速度慢**

使用国内镜像源（清华源）：

```bash
pip install 包名 -i https://pypi.tuna.tsinghua.edu.cn/simple
```

一劳永逸的设置：
```bash
pip config set global.index-url https://pypi.tuna.tsinghua.edu.cn/simple
```

## 1.6 学习Python的正确心态

### 新手最容易犯的三个认知错误

**错误1："我要把所有语法都记住才能开始写程序"**

不必。程序员每天都在查文档、搜Google。关键是**理解概念**，具体的语法细节忘了就查。

**错误2："报错就是我写错了，我好笨"**

报错是编程的常态。每一个错误信息都是 Python 在告诉你"这里有问题，我帮你找到了"。学会读报错信息比学会写代码更重要。每个错误都让你更了解这门语言。

**错误3："书上的例子我看得懂，但自己写就写不出来"**

这是正常的。看懂和会写之间有巨大的鸿沟，唯一的桥梁是**动手敲代码**。把书上的例子自己敲一遍，改一改参数看看结果怎么变，把两个例子组合起来做点新东西——这才是真正的学习。

### 学习的正确姿势

1. **边看边敲**：不要复制粘贴，每一行代码亲手敲出来
2. **改参数实验**：每学一个新概念，试着改动代码里的值，观察输出如何变化
3. **先猜后验**：看到一段代码，先猜它会输出什么，再运行验证
4. **报错别跳过**：遇到报错不要急着重新来过，逐行读错误信息
5. **小项目驱动**：每学完一章，用所学内容做一个"小玩意儿"

> 编程不是被动的知识学习，而是主动的技能训练。就像学游泳——看再多教程也不如下水扑腾几次。
