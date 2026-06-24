# Python程序设计 - 知识库

## 课程概述
Python是一种解释型、面向对象的高级编程语言，具有简洁的语法和强大的功能库。

## 第1章 Python基础
### 1.1 变量与数据类型
- 整数（int）
- 浮点数（float）
- 字符串（str）：单引号或双引号
- 布尔值（bool）：True/False
- 列表（list）：有序可变集合
- 元组（tuple）：有序不可变集合
- 字典（dict）：键值对集合
- 集合（set）：无序不重复集合

### 1.2 运算符
- 算术运算符：+ - * / // % **
- 比较运算符：== != > < >= <=
- 逻辑运算符：and or not
- 赋值运算符：= += -= *=
- 成员运算符：in not in

### 1.3 控制流
- if/elif/else 条件判断
- for 循环：迭代遍历
- while 循环：条件循环
- break/continue 循环控制

## 第2章 函数与模块
### 2.1 函数定义
```python
def function_name(parameters):
    """文档字符串"""
    # 函数体
    return result
```

### 2.2 参数类型
- 位置参数
- 关键字参数
- 默认参数
- 可变参数：*args 和 **kwargs

### 2.3 作用域
- 局部变量（函数内部）
- 全局变量（模块级别）
- global 关键字
- nonlocal 关键字（闭包中）

### 2.4 模块与包
- import 语句
- from ... import
- __name__ == "__main__"
- pip 安装第三方包

## 第3章 面向对象编程
### 3.1 类与对象
- class 关键字定义类
- __init__ 构造方法
- self 参数
- 实例属性 vs 类属性

### 3.2 继承与多态
- 单继承
- 多重继承
- super() 调用父类
- 方法重写
- isinstance() / issubclass()

### 3.3 特殊方法（魔术方法）
- __str__ / __repr__
- __len__ / __getitem__
- __iter__ / __next__
- __enter__ / __exit__（上下文管理器）

## 第4章 常用数据结构
### 4.1 列表操作
- 增：append() insert() extend()
- 删：remove() pop() clear()
- 排序：sort() sorted()
- 列表推导式：[x for x in iterable if condition]

### 4.2 字典操作
- 增/改：dict[key] = value
- 删：pop() popitem() del
- 遍历：keys() values() items()
- 字典推导式

### 4.3 集合操作
- 交集、并集、差集、对称差

## 第5章 文件操作与异常处理
### 5.1 文件读写
- open() 函数：模式 r w a rb wb
- with 语句自动关闭
- 读取：read() readline() readlines()
- 写入：write() writelines()

### 5.2 异常处理
- try/except/else/finally
- 常见异常：ValueError TypeError KeyError IndexError
- raise 抛出异常
- 自定义异常类

## 第6章 常用标准库
- os：操作系统接口
- sys：系统参数和函数
- datetime：日期时间处理
- json：JSON数据处理
- re：正则表达式
- random：随机数生成
- collections：高级数据结构（Counter deque defaultdict）
- itertools：迭代器工具
