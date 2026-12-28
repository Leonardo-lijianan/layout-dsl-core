# abc 执行通道协议

> grey 管文件，abc 管命令。两条通道完全独立。
abc 看 grey 只是一个可执行工具（headless），不解析其输出、不参与其文件操作。

> 本文是 `[ABC]` 注入提示词指向的详细协议。提示词只列能力清单，参数 schema 与示例以本文为准。

## 1. 包裹格式

```
<<abc
{"cmd":"polyforge check"}
abc>>
```

单条命令一个块。一批多个块时，abc 按顺序逐条处理。

## 2. `.abcallow`

- 位置：项目根。
- 权限：**模型不可读写**。grey 侧把 `.abcallow` 与 `.greyignore` 同列为保留文件名，任何 read/write/patch/delete/move 直接拒绝。abc 侧不参与该文件的保护。
- 格式：一行一条完整命令，**无通配符、无 glob、无前缀匹配**。

```
polyforge check
polyforge gen
polyforge ir
git status
git diff
```

要放行带参数的命令，逐行写全：

```
polyforge gen --target=backend
polyforge gen --allow-breaking
```

## 3. 匹配规则

1. `cmd` 先按 shell 分隔符（`;` `&` `|` 换行）切成若干**子段**。
2. 每个子段按空白切分为 argv；`.abcallow` 每行同样先切段再切 token。
3. 子段数必须一致，且每个子段逐 token 完全相等才算命中（不做大小写归一、不做前后缀匹配）。
4. **每个子段都要各自命中白名单**：`git status && node evil.js` 不会因为 `git status` 在名单里就整体放行。
5. 未命中：拒绝，不执行。

## 4. 执行

命中后：

- 按分隔符拆出的**每个子段依次执行**；任一段非零退出即停止后续段，并汇总各段输出。
- 每个子段以 `execFile` 直接执行（`cwd` = 项目根）。Windows 下非 `.exe` 入口会经 `cmd /d /s /c` 包装，因此子段内部不要再用重定向/管道等 shell 元字符，需要多步就写成多个子段或多次调用。
- 硬闸在执行前已对**每个子段**检查固定禁止列表与内联代码禁令（见 `protocol.md`）。
- 超时：`[oneshot]` 30s、`[task]` 300s；单次可用 `timeoutMs` 覆盖（钳制在 1s ~ 5min）。更长任务请用 `background` 走后台。超时先 SIGTERM（给进程 flush 缓冲的机会），2s 后 SIGKILL，并在结果中标注「超时被杀」。
- 可选 `cwd`：指定工作区内的子目录执行，越出工作区（含 `..` 逃逸）直接拒绝。
- 多段命令返回 `segmentResults`：逐段 `{ cmd, ok, exitCode, durationMs, timedOut }`，便于定位哪一段失败。
- 输出：截断到 8KB，避免撑爆上下文。

## 4.5 自动 scaffold（整套 `.abc/` + `.abcallow`）

**触发时机**（四个）：
1. bridge 启动后，对当前工作区补一次（仅当已有 `.abcallow`）。
2. `set-workspace` 切到新工作区后（仅当该工作区已有 `.abcallow`）。
3. `ask` 注入提示词前（仅当已有 `.abcallow`）。
4. 显式消息 `{"type":"scaffold-abc","force":true}`：无条件整套生成（即使没有 `.abcallow`）。

**行为**：从 `bridge/templates/` 读取模板，在工作区补齐下列文件：

| 目标 | 模板 |
|---|---|
| `.abc/Description.md` | `Description.md` |
| `.abc/protocol.md` | `protocol.md` |
| `.abc/abc-exec-protocol.md` | `abc-exec-protocol.md` |
| `.abc/notes/README.md` | `notes-README.md` |
| `.abcallow` | `abcallow` |
| `.abc/jobs/` | （空目录，日志落点） |

**不覆盖原则**：默认 `overwrite:false`，已存在的文件一律跳过，只补缺失。传 `overwrite:true` 才覆盖。

**返回**：`scaffold-abc-result` 带 `created / skipped / errors` 三个数组。

**为什么依赖 `.abcallow`**：`[ABC]` 提示词此前依赖 `.abc/Description.md` 存在，文件被删/未建时提示词会凭空消失。现在改为依赖 `.abcallow`（更稳定的信号：用户在用 abc 命令通道）。

**全新工作区自动生成（2026-10-27 B 方案修正版）**：bridge 启动 / `set-workspace` 直接调 `scaffoldAbc(ws, { force: true })`。`force` 只绕过 gate，`overwrite:false` 保证已存在 skip——**逐项补齐，不做整体判定**。早期版本用 `isFreshWorkspace()` 判 `.abc` 是否存在，但 `reconcileJobsRegistry()` 会在 `set-workspace` 早期建出 `.abc/jobs`，使判定永远 false，已删除。启动路径对已删除的历史工作区有 existsSync 守卫。

**仍不生效的场景**：`ask` 注入提示词前仍要求已有 `.abcallow`（提示词本身就是“你在用 abc”的信号）。

## 5. 前台 vs 后台（A + C）

### 5.1 `.abcallow` 支持类型标注

每行可带可选前缀，格式 `[type] 命令`：

| type | 默认行为 | 用途 |
|---|---|---|
| `[server]` | **后台** | dev server、spring-boot:run 等永不退出的命令 |
| `[task]` | 前台 | 30s 内能跑完的任务（build、test） |
| `[oneshot]` | 前台 | 短命令（默认值，无标注即此） |

示例：


[server] npm run dev
[server] mvn spring-boot:run
[task] npm run test
[task] npm run build
[oneshot] git status
polyforge check


**兼容**：无前缀的行等同 `[oneshot]`，旧白名单不用改。

### 5.2 显式覆盖

`<<abc {"cmd":"...", "background":true} abc>>` 强制后台。
`<<abc {"cmd":"...", "background":false} abc>>` 强制前台。
显式设置优先于白名单标注。

### 5.3 后台返回


{
  "ok": true,
  "cmd": "npm run dev",
  "background": true,
  "jobId": "j-m3k1a2-x7f2b9",
  "pid": 12345,
  "logFile": ".abc/jobs/j-m3k1a2-x7f2b9.log"
}


立即返回，不等待进程结束。

### 5.4 后台任务查询（LLM 用）

三个新消息类型，与 `exec-cmd` 平级：

| 消息 | 参数 | 返回 |
|---|---|---|
| `job-status` | `jobId` | `{ ok, status, exitCode, durationMs, startTime, endTime, pid }` |
| `job-tail` | `jobId`, `lines`（默认 50，上限 500）, `offset`（可选，增量读取起点） | `{ ok, totalLines, tail, nextOffset, size }` |
| `job-kill` | `jobId` | `{ ok, pid }`，Windows 用 `taskkill /T /F` 杀整棵进程树 |
| `job-list` | — | 所有后台任务的元信息 |

**轮询节奏建议**：起后台后，做点别的，3-5 秒后再查 `job-status` / `job-tail`。不要空转。

### 5.5 实时日志（人看）

日志落到 `.abc/jobs/<jobId>.log`，**人可以直接 `tail -f` 看实时输出**。

这是给人用的，不是推给 LLM 的——**LLM 轮询即可，推送对 LLM 无意义且会阻塞**。

### 5.6 已知边界

- 后台进程**不随 bridge 退出而终止**（`detached + unref`）。需要终止时用 `job-kill`。
- `job-kill` 在 Windows 上用 `taskkill /T /F` 杀进程树；Linux 上用 `kill -9 -<pgid>`。
- `.abc/jobs/` 目录随工作区走。切换工作区后旧 job 仍在原工作区的 `.abc/jobs/` 下。
- **bridge 重启后**会对 registry 里状态仍为 `running` 的 job 做一次 pid 存活校验（`process.kill(pid, 0)`），已死则标记 `status: "exited"` + `stale: true`（exitCode 未知）。避免重启后陈旧状态导致 `job-kill` 误杀被复用的 pid。

## 6. gen 前置校验

`.abcallow` 放行 `polyforge gen` 后，abc 额外检查：

1. 解析 `polyforge.config.yaml` 的 `outputs.*` 路径。
2. `realpath` 后必须都在项目根内。
3. 任一越界即拒绝执行，返回原因。

这一步堵的是「命令合法 + 配置被改成写到工作区外」。

## 7. 返回格式

成功：

```
<<abc
{"ok":true,"cmd":"polyforge check","exitCode":0,"durationMs":1234,"output":"..."}
abc>>
```

拒绝：

```
<<abc
{"ok":false,"cmd":"polyforge gen --allow-breaking","reason":"命令不在 .abcallow 白名单内"}
abc>>
```

拒绝要返回明确原因，模型才知道换方式，不会反复重试同一条。

## 8. 审计

每次尝试（含被拒）写一条，落在 abc 私有目录（模型不可写）：

```json
{"ts":"2026-10-21T...","cmd":"polyforge check","argv":["polyforge","check"],"cwd":"F:\\Code\\sky-trial","allowed":true,"exitCode":0,"durationMs":1234,"outputHead":"...","outputTail":"..."}
```

## 9. 已知边界（非后台相关）

- 协议管住「模型不能执行白名单外的命令」，管不住「白名单内的工具自身有 bug 或恶意代码」。后者靠工具本身的信任，不在本协议范围。
- `.abcallow` 的保护只依赖 grey 的保留文件名规则，abc 不重复实现。


## 10. 交互通道 ask_user（选择题 / 简答题）

### 10.1 定位

第三种 abc 语义：不是执行命令，也不是文件宏，而是**向用户提问**。LLM 需要用户在选项中做选择、或需要用户补充文字时使用。普通聊天里问的问题**不会回灌**给 LLM，ask_user 会。

### 10.2 格式


<<abc
{
  "action": "ask_user",
  "id": "唯一标识（可选）",
  "title": "可选标题",
  "questions": [
    {"id":"q1","type":"single","prompt":"题干","options":["A","B"],"required":true},
    {"id":"q2","type":"multiple","prompt":"多选题干","options":["A","B","C"]},
    {"id":"q3","type":"text","prompt":"简答题干","placeholder":"自由作答"},
    {"id":"q4","type":"boolean","prompt":"是/否题"}
  ]
}
abc>>


| type | 控件 | 答案类型 |
|---|---|---|
| `single` | 单选 radio | 字符串（选中的 option） |
| `multiple` | 多选 checkbox | 字符串数组 |
| `text` | 多行 textarea | 字符串 |
| `boolean` | 是/否 radio | true / false |

- `required`：缺省 `true`；为 `true` 时未答不能提交（前端拦截，红框提示）。
- `id`：题目唯一标识，回灌时用于对齐。缺省按 `q0/q1/...` 自动编号。

### 10.3 挂起语义（重要）

**ask_user 会挂起本轮所有其他操作，不是丢弃。** LLM 在发出 ask_user 的同一回复里如果还带了 grey 文件操作或 abc 命令，那些操作会被**暂存**，等用户答完题后继续处理（执行/待批准），处理完再把答案与结果一起回灌给 LLM。前端日志会记录「ask_user 挂起：本轮 N 个 grey 块 / M 条命令将在答题后继续处理」。

处理顺序（答题后）：
1. 关闭模态框，把表单替换为只读 Q&A 摘要。
2. `resume` 模式继续处理当前回复里的 grey/cmd——该等待批准的仍等待批准（不会因为答题就自动批准）。
3. 全部处理完后，把答案 + 操作结果一起回灌给 LLM（`pendingFollowUp` 续发一次）。
4. 如果本轮本来就没有 grey/cmd，答题后直接续发。

同时 Auto / Loop 会自动暂停（答题是 human-in-the-loop，不能让自动流程替用户答）。答完后恢复为手动模式，需要继续自动跑要用户重新点。

**已知限制**：resume 过程若 pre-exec 再次失败，会走普通失败续发，`pendingFollowUp` 丢失（极罕见）。

### 10.4 流程

1. content.js 解析回复，发现 `action==="ask_user"` → 从 grey 解析文本中剥离，不送 pre-exec。
2. 弹出模态框（居中、大尺寸，不挤在 380px 面板里）渲染表单。
3. 用户填答 → 前端校验 required → 发 `{type:"submit-answer", questionId, questions, answers}`。
4. bridge 用 `formatAnswers()` 格式化为文本，追加进 `lastCmdResultText`。
5. 前端把表单替换为只读 Q&A 摘要，触发一次 `handleAsk`（单回合，不进 Loop）。
6. 下一次 ask 的 prompt 里，答案块作为 priorParts 前置注入。

### 10.5 回灌格式


=== 用户回答 === (id: xxx)
[q1 single] 题干
  答: B
[q2 multiple] 多选题干
  答: A, C
[q3 text] 简答题干
  答: 用户输入的文字
[q4 boolean] 是/否题
  答: 是


- 未作答：`答: (未作答)`
- 超长：整体截断到 16KB，末尾加 `(回答过长已截断到 16KB)`

### 10.6 安全边界

- 答案只作为**纯文本**回灌进 prompt，不经过 pre-exec / exec，不进 `.abcallow`。
- 用户在答案里粘贴 `<<abc {"cmd":...}>>` 也只会作为文本被 LLM 读到——content.js 只解析 **LLM 回复**里的块，不解析**发出去的 prompt**。
- bridge 不存 pending 问题状态，问题由前端持有，答案一次性提交，无状态、重启无残留。
