# 附录A：新手常见错误大全

> 每个错误都是一次学习机会。本章汇总了Python新手最高频的错误及其原因和解决方法。当你的代码报错时，先来这里看看——90%的情况都能找到答案。

## A.1 语法错误（SyntaxError）

### 忘记冒号

```python
# 错误
if score > 60       # SyntaxError: expected ':'
    print("及格")

for i in range(5)   # SyntaxError: expected ':'
    print(i)

# 正确
if score > 60:
    print("及格")
```

### 缩进错误

```python
# 错误1：混用Tab和空格
def greet():
    print("Hello")   # 这行用了空格
	print("World")   # 这行用了Tab → IndentationError

# 错误2：缩进层次不对
if True:
print("Hello")       # IndentationError: expected an indented block

# 错误3：莫名其妙的缩进
print("Hello")
    print("World")   # IndentationError: unexpected indent

# 正确：统一用4个空格
if True:
    print("Hello")
```

### 括号不匹配

```python
# 错误
print("Hello"         # SyntaxError: '(' was never closed
data = [1, 2, 3       # SyntaxError: '[' was never closed

# 正确
print("Hello")
data = [1, 2, 3]
```

### 字符串引号不匹配

```python
# 错误
name = "小明'        # SyntaxError
text = "他说："你好""  # SyntaxError（中文引号）

# 正确
name = "小明"
text = '他说："你好"'  # 单双引号混用
text = "他说：\"你好\""  # 转义
```

## A.2 名称错误（NameError）

### 变量未定义就使用

```python
# 错误
print(name)  # NameError: name 'name' is not defined

# 正确
name = "小明"
print(name)
```

### 拼写错误

```python
student_name = "小明"
print(student_nmae)  # NameError（拼错了！name → nmae）
```

### 变量作用域问题

```python
# 错误
def func():
    count = 10

func()
print(count)  # NameError: count 是局部变量，外面看不到

# 正确
def func():
    return 10

count = func()
print(count)  # 10
```

## A.3 类型错误（TypeError）

### 字符串和数字混用

```python
# 错误
age = input("年龄: ")  # input返回的是字符串！
print("明年你" + (age + 1) + "岁")  # TypeError

# 正确
age = int(input("年龄: "))
print(f"明年你{age + 1}岁")
```

### 对不可变对象赋值

```python
# 错误
s = "Hello"
s[0] = "h"        # TypeError: 'str' object does not support item assignment

t = (1, 2, 3)
t[0] = 10         # TypeError: 'tuple' object does not support item assignment

# 正确：创建新的
s = "h" + s[1:]   # "hello"
t = (10,) + t[1:]  # (10, 2, 3)
```

### 函数参数数量不对

```python
# 错误
def add(a, b):
    return a + b

add(1)       # TypeError: add() missing 1 required positional argument: 'b'
add(1, 2, 3) # TypeError: add() takes 2 positional arguments but 3 were given

# 正确
add(1, 2)  # 3
```

### 对 None 调用方法

```python
# 错误
result = None
print(result.upper())  # AttributeError: 'NoneType' object has no attribute 'upper'

# 正确：先检查
if result is not None:
    print(result.upper())
```

## A.4 索引错误（IndexError / KeyError）

### 列表索引越界

```python
# 错误
fruits = ["苹果", "香蕉", "橘子"]
print(fruits[3])   # IndexError: list index out of range
# 索引是 0, 1, 2，没有3！

# 正确
if len(fruits) > 3:
    print(fruits[3])
```

### 字典键不存在

```python
# 错误
student = {"name": "小明", "age": 20}
print(student["grade"])  # KeyError: 'grade'

# 正确：用get
print(student.get("grade", "未知"))

# 或先检查
if "grade" in student:
    print(student["grade"])
```

## A.5 属性错误（AttributeError）

```python
# 错误
numbers = [1, 2, 3]
numbers.add(4)    # AttributeError: list没有add方法，是append！

text = "hello"
text.append("!")  # AttributeError: 字符串没有append方法

# 正确
numbers.append(4)
text += "!"
```

## A.6 逻辑错误（不报错但结果不对）

这类错误最隐蔽——程序能运行但输出错误。

### 混淆 = 和 ==

```python
# 错误
if x = 10:         # SyntaxError（但如果是x=True就不会报错！）
    print("x是10")

if x == True:      # 能跑但不对（1也等于True，但不等于 is True）
    pass

# 正确
if x == 10:
    print("x是10")
```

### 可变默认参数陷阱

```python
# 错误
def add_item(item, items=[]):
    items.append(item)
    return items

print(add_item(1))  # [1]
print(add_item(2))  # [1, 2]   ← 你可能期望 [2]！

# 原因：默认参数在函数定义时只创建一次
# 正确
def add_item(item, items=None):
    if items is None:
        items = []
    items.append(item)
    return items
```

### 在遍历列表时修改列表

```python
# 错误：跳过了元素！
nums = [1, 2, 3, 4, 5]
for n in nums:
    if n % 2 == 0:
        nums.remove(n)
print(nums)  # [1, 3, 5]  —— 看起来对但是运气好

# 原因：remove会改变列表长度，导致遍历时跳过元素
# 正确：创建新列表
nums = [1, 2, 3, 4, 5]
nums = [n for n in nums if n % 2 != 0]
print(nums)  # [1, 3, 5]
```

### 浮点数精度问题

```python
# 错误预期
print(0.1 + 0.2)  # 0.30000000000000004，不是0.3！

# 原因：浮点数在计算机中是二进制表示的，有些十进制小数无法精确表示
# 正确：用round或用Decimal
print(round(0.1 + 0.2, 1))  # 0.3

# 涉及金额时用Decimal
from decimal import Decimal
print(Decimal("0.1") + Decimal("0.2"))  # 0.3
```

### 浅拷贝的意外

```python
# 错误预期
import copy
original = [[1, 2], [3, 4]]
shallow = original.copy()  # 或 original[:]
shallow[0][0] = 99
print(original)  # [[99, 2], [3, 4]] ← 原列表也变了！

# 原因：浅拷贝只复制了外层列表，内层列表还是共享的引用
# 正确：深拷贝
deep = copy.deepcopy(original)
deep[0][0] = 99
print(original)  # [[1, 2], [3, 4]] ← 不变
```

## A.7 文件相关错误

### 文件编码错误

```python
# 错误
with open("data.txt", "r") as f:   # 中文文件没指定编码
    content = f.read()  # UnicodeDecodeError

# 正确
with open("data.txt", "r", encoding="utf-8") as f:
    content = f.read()
```

### 忘记关闭文件（不用担心了）

```python
# 用with就不需要手动close——这是唯一推荐的方式
with open("data.txt", "r", encoding="utf-8") as f:
    content = f.read()
# 自动关闭，安全
```

## A.8 import 相关错误

```python
# 错误1：文件名和标准库重名
# 你创建了 random.py，然后 import random 导入了自己的文件！

# 错误2：循环导入
# a.py: from b import func_b
# b.py: from a import func_a
# → ImportError!

# 错误3：相对导入用错
# from . import mymodule  # 只能在包内使用，直接运行会报错
```

## A.9 调试技巧

遇到错误时，按以下步骤排查：

1. **读错误信息的最后一行**——它告诉你错误类型
2. **看 Traceback 的最后一段**——它告诉你错误发生在哪一行
3. **用 print() 大法**——在可疑位置前打印变量值
4. **检查变量类型**——`print(type(x))` 往往能发现类型不匹配的问题
5. **逐步注释**——把代码注释掉一部分，二分法定位问题行
6. **用 IDE 的断点调试**——比 print 更高效

```python
# print调试示例
def calculate_average(scores):
    print(f"DEBUG: scores = {scores}")     # 看看输入是什么
    print(f"DEBUG: type = {type(scores)}")  # 看看是什么类型

    if not scores:
        print("DEBUG: scores为空")
        return 0

    total = sum(scores)
    count = len(scores)
    print(f"DEBUG: total={total}, count={count}")  # 看看中间值

    return total / count
```

> 每个Python高手都经历过无数次报错。区别不在于他们不犯错，而在于他们能快速读懂错误信息并定位问题。错误信息不是敌人，是老师。
