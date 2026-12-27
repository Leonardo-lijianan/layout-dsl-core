# 最新的设计定案

```
adc (core 机制)  →  ldc/checker (判定)  →  ldc/renderer (ViewIR)  →  lde/editor (HTML/CSS/JS)
                                                    ↑ 公开接口
                              第三方编辑器 ──────────┘  只吃 IR

packages/layout-dsl-core/src/renderer/ ← 层名，留在 -er 家族
  index.ts   render(project, defs): ViewIR
  meta.ts    → WidgetMeta
  node.ts    → ViewNode
  props.ts   → ResolvedProps
  types.ts   ViewIR / ViewNode / WidgetMeta / Binding   ← 数据词表，不押韵

src/lde/editor/
  mount(ir: ViewIR, container)   ← 官方适配器
```
够，但"够"的前提得说死：**对 YAML 解析出的普通对象树、且回调只读不改写，这两个 `if` 把控制流穷尽了**。

拆开看，任意 `value` 落进这四类，没有第五类：

| `value` | 走哪 | 结果 |
|---|---|---|
| 数组 | `if #1` | 逐项递归、索引进 path、`return` 截断 |
| 非 null 对象（含 POJO / Date / Map / Set） | `if #2` | 前序 `visit` + `Object.entries` 下钻 |
| `null` | `value &&` 短路 | 静默，躲开 `typeof null === 'object'` 老坑 |
| 原始值（string/number/bool/undefined/bigint/symbol/function） | 两个都不中 | 叶子，no-op，递归基 |

第 4 类不是漏分支，是**故意的递归基**：探针要找的 `dict`/`bind`/`to`/`id` 只可能是对象上的字段，原始值本身不携带结构，也不该被 `visit` 看一眼。

## 两个 `if` 真正在防的事

**`Array.isArray` 必须在 `typeof === 'object'` 前面**。数组也是对象，若顺序反过来，数组会被 `Object.entries` 当成 `{0:…, 1:…}` 下钻，`path` 拼出 `/0` 看似一样，但 `visit` 会对**数组本身**回调一次，探针可能把数组上的自定义字段当业务字段扫。先判数组并 `return`，数组层不回调、只当容器——这是有意的。

**`value &&` 不是冗余**。`typeof null === 'object'`，少了它 `visit(null, …)` 之后 `Object.entries(null)` 直接抛。实测 null 走 0 次 visit，靠的就是短路。

## 但"够"有四条隐含假设，破一条就得加东西

1. **输入是 YAML/JSON parse 出来的值**，没有 `Date`/`Map`/`Set`/class 实例。这类 `typeof === 'object'` 会命中 `if #2`，但 `Object.entries` 返回 `[]`，于是**多回调一个空对象、不下钻**——不崩、不产错（探针 `typeof obj.id !== 'string'` 自然跳过）。当前文档遇不到，注释标明假设即可；真要收紧，在 cast 前加 `Object.getPrototypeOf(obj) === Object.prototype` 判断，别用 `instanceof`。
2. **无循环引用**。YAML 不成环；若哪天拿去扫运行时对象，得加 `WeakSet<object>` 防重入。
3. **回调不改写 `obj`**。现在 `visit` 只读、`walk` 也不写；若回调里 `delete obj.x` 或改结构，`Object.entries(obj)` 快照已取，行为会飘。当前契约是只读，够。
4. **键里没有 `/` 或 `~`**。RFC 6901 要转义成 `~1`/`~0`，这项目字段名全是固定标识符，没做转义；`walk` 放 core 迟早被复用，注释写明"当前不转义"比偷偷加逻辑好。

这四条**都不是"再加一个 if"**，是契约注释 + 未来按需收紧。补 `else` 抛错反而错：`walk` 一判形状就越回结构层，而 `project` 是先过 `validateLdc` 才进判定层的；`visible: "state.list.length>0"`、`params: { kw: "${kw}" }` 这些字符串叶子第一次跑就该静默，抛错全红。

## 跟后面讨论对得上

- 换个 DSL 的 `*.adc.yaml`、或普通 `*.yaml` parse 后，这 10 行**一个字不用改**——这就是"最小完整机制"的意思：完整性在分支穷尽，不在功能齐全。
- `$slotAllowed` / `$hooks` / `$noUnused` 接进来，加的是探针和 decl 行数，不是 walk 的 `if`。
- 一次 walk 挂多个探针那版，递归形状完全不变，还是这两个 `if`。

一句话：**两个 `if` 对"带坐标的纯对象树扫描"是完备的；缺的不是分支，是把四条假设写进注释。** 你把控落笔时，把假设注明、别补 `else`、别为"显得通用"提前加 `WeakSet`/POJO 收紧，就稳了。
