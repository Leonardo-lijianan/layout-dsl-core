# abc 协议

abc 块是 grey 块的宏，由 content.js 在 pre-exec / exec 前翻译成 local_file.v1 块，再交给 grey 执行。

## 动作

| action | 参数 | 展开为 |
|---|---|---|
| read_desc | — | read_file .abc/Description.md |
| list_notes | since（可选，暂未过滤） | list_dir .abc/notes |
| append_note | date（默认今天）、title、content | append_file .abc/notes/<date>-<title>.md |
| update_desc | content | write_file .abc/Description.md |
| ask_user | id, title, questions[] | （交互通道，不转 grey 块。弹模态框向用户提问，答案回灌。详见 abc-exec-protocol.md §10） |
| browse | url | （网页抓取通道，不转 grey 块。bridge 调 agent-browser 抓取网页正文并回灌。） |
| scholar | query, count（可选） | （轻量学术搜索通道，不转 grey 块。bridge 经 MCP 调 scholar-search-mcp，Semantic Scholar + arXiv。） |
| anysearch | query（必填）、domain / subDomain / subDomainParams（可选，走垂直域拿实时结构化数据）、count（可选） | （通用搜索 + 垂直域通道，不转 grey 块。bridge 经 MCP 调 AnySearch 远程服务。） |

## 语法

标签名 abc，json 里 protocol 填 abc.v1，action 取上表。标签外壳与 grey 块一致（两侧各一对尖括号）。

## 注入

工作区根存在 `.abcallow` 时，bridge 在带 fmt 的 ask 前自动加 `[ABC]` 引导：先读 Description.md，细节按日期读 notes/，完整命令与交互协议见 abc-exec-protocol.md。

## 命令禁用

cmd 块除匹配 `.abcallow` 白名单外，还会先过两道硬闸（均逐段检查，`;`/`&`/`|`/换行切分后逐个子段核对，防止串联绕过）：

1. 固定禁止列表：`node`、`npx`、`cmd`、`powershell`、`pwsh`、`bash` 等（精确匹配 argv[0] 的 basename，不区分大小写、去掉 .exe）。
2. 内联代码禁令：解释器 `python`/`python3`/`py`/`perl`/`ruby`/`php` 后跟 `-c`/`-e`/`--eval`/`-p`/stdin（`-`）或裸 REPL，一律拒绝——避免当场执行任意临时代码。脚本模式（`python run/x.py`）与模块模式（`python -m pytest`）不受影响。

两道闸都硬编码，不读取 `.abcbanned`，也不能通过白名单或 allow-cmd 覆盖。

## 约定

- Description.md 保持一屏内：项目一句话、结构、当前阶段、怎么跑、去哪看。
- notes 按 YYYY-MM-DD-主题.md 归档，一篇一个会话。
