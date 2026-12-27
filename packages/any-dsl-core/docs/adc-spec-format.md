# ADC Spec 文件结构

> 本文说明 `any-dsl-core` 使用的 `*.adc.yaml` spec 格式。ADC 包入口位于
> `packages/any-dsl-core/src/index.ts`；它提供 spec 加载、引用检查、TypeNode
> 结构校验及通用约束能力，不包含具体 DSL 的业务规则。
> 导入库入口不会自动运行 CLI。仓库根目录构建后，可运行
> `npm run validate:adc -- assets/adc/schemas/core.adc.yaml`。
>
> 仓库结构和依赖方向见[项目结构与编码规范](./project-and-code-conventions.md)：
> `index.ts` 是公共导出，`runtime.ts` 负责运行时装配；`loader/`、`checker/`、
> `diagnostics/` 按职责组织实现。公共和跨模块类型放在 `types/`，私有类型留在所属模块。

```yaml
adc-version: "0.1"          # 必需，x.y
id: "example:document"     # 必需，<namespace>:<name>
version: "1.0.0"            # 必需，spec 自身 semver，x.y.z
root: { ... }               # 必需，文档根类型，内联 TypeNode
imports: []                 # 可选，默认 []，specId[]
types: {}                   # 可选，默认 {}，Map<TypeName, TypeNode>
targets: {}                 # 可选，默认 {}，Map<Identifier, Target>
refs: []                    # 可选，默认 []，TargetRef[]
constraints: []             # 可选，默认 []，Constraint[]
extensions: {}              # 可选，默认 {}，任意对象
```

## adc-version
格式：`x.y`

正则：`^\d+\.\d+$`

只写 `x.y`，不写 patch。`adc` 不作为别名保留。

## id
匹配规则：

```regex
^[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?$
```

- 格式固定为 `<namespace>:<name>`
- `-` 不能放在 `<namespace>` 或 `<name>` 结尾
- 允许单字符 `<namespace>` 或 `<name>`
- `imports` 每项、跨文档 `target` 的 `specId`、跨文档 `ref.ref` 的 `specId` 都使用同一个 `id` 体系
- 不提供单独 `namespace` 字段

## version
格式：`x.y.z`

正则：`^\d+\.\d+\.\d+$`

表示这份 ADC spec 自身的版本。

## root
必需。被本 spec 校验的实例文档根类型，值为 `TypeNode` 对象。

`root` 必须是内联 `TypeNode` 对象，不能写成字符串引用。需要递归或复用的类型放入 `types`，通过 `{ type: ref, ref: TypeName }` 引用。

## imports
可选，默认 `[]`。元素为 `specId`，且 `uniqueItems: true`。

每项是目标 ADC 文件的 `id`，格式同 `id` 规则，不是文件路径、不是包名。

```yaml
imports:
  - "shared:common-types"
```

loader 查找顺序固定：

1. 已加载内存索引：本次加载过程中已读过的 ADC 文件，按 `id` 查
2. 宿主配置的 `mappings: Record<id, file>`
3. 宿主配置的 `specDirs` 扫描 `*.adc.yaml`，按顶层 `id` 建索引
4. 找不到 → `Issue{ code: "import-not-found" }`

冲突与循环：

- 同一 `id` 出现在多个文件或 mapping 覆盖扫描索引 → `Issue{ code: "duplicate-spec-id" }`
- 循环 import → `Issue{ code: "import-cycle" }`

## types
可选，默认 `{}`。`Map<TypeName, TypeNode>`。

### 命名约束

- `types` 的 key 必须是 `TypeName`，使用大驼峰（允许 `_`）：`^[A-Z][A-Za-z0-9_]*$`
- `TypeObject.fields` 的 key 必须是 `FieldName`，使用小驼峰（允许 `_`）：`^[a-z][A-Za-z0-9_]*$`
- 本地及跨文档类型引用都使用大驼峰 `TypeName`；`targets` 等目标标识仍使用通用 `Identifier`

12 个内置 `type`：

```text
object | array | map | union | enum | const | ref |
string | number | integer | boolean | dynamic
```

### TypeNode

**所有类型位置的值永远是 `TypeNode` 对象，必须带 `type`。** 不存在字符串简写形式。

各 `type` 的字段：

| type | 字段 |
|---|---|
| `object` | `fields?: Map<FieldName, Field>`、`additionalProperties?: boolean \| TypeNode` |
| `array` | `of: TypeNode` 必填、`minItems?: integer`（>=0）、`maxItems?: integer`（>=0）、`uniqueItems?: boolean` |
| `map` | `of: TypeNode` 必填、`keyPattern?: string`（限制 map key） |
| `union` | `union: TypeNode[]` 必填，`minItems: 1` |
| `enum` | `enum: any[]` 必填，`minItems: 1` |
| `const` | `const: any` 必填 |
| `ref` | `ref: string` 必填，合法值见 `ref.ref` |
| `string` | `pattern?: string`、`minLength?: integer`（>=0）、`maxLength?: integer`（>=0） |
| `number` / `integer` | `minimum?: number`、`maximum?: number` |
| `boolean` | 无 |
| `dynamic` | 无 |

所有 `type` 都额外允许：

| 字段 | 默认 | 说明 |
|---|---|---|
| `notNull` | `true` | `false` 表示该类型的值可以是 `null` |
| `description` | — | 可选，string |
| `extensions` | — | 可选，任意对象 |

`TypeNode` 不允许未声明的多余字段（`unevaluatedProperties: false`）。

`uniqueItems: true` 要求数组元素不重复；`keyPattern` 使用正则校验 map 的每个 key。

`npm run gen:core` 从 `packages/any-dsl-core/assets/adc/schemas/adc.schema.yaml` 的 `$defs`
生成 `packages/any-dsl-core/assets/adc/schemas/core.adc.yaml`。`allOf` 会合并对象字段和必需字段，
`oneOf` 会转换为 `union`；由于 `union` 不普遍表达 oneOf 的“恰好一个分支”语义，
生成时会输出提示，无法映射的关键字则会报错而不是静默丢弃。

`notNull` 与 `required` 正交：

| `required` | `notNull` | 语义 |
|---|---|---|
| `true` | `true` | 键必须出现，值必须非 null |
| `true` | `false` | 键必须出现，值可以是 null |
| `false` | `true` | 键可省略；出现时必须非 null |
| `false` | `false` | 键可省略；出现时可以是 null |

### ref.ref

`type: ref` 时 `ref` 字段是字符串，只能是以下两种形式之一：

1. 本地类型名：`TypeName`
   - 使用大驼峰（允许 `_`）：`^[A-Z][A-Za-z0-9_]*$`
   - 必须存在于本 spec 的 `types` 中（运行时检查）
2. 跨文档类型：`CrossTypeRef`
   - 格式：`<specId>#<TypeName>`
   - 类型名使用大驼峰（允许 `_`）：`^[A-Z][A-Za-z0-9_]*$`
   - `specId` 必须出现在本 spec 的 `imports` 中（运行时检查）

不允许：
- `ref: string` / `number` / `integer` / `boolean` / `dynamic` 等 builtin 名
- `ref` 指向自身形成 `ref -> ref` 的纯占位链（允许目标 `TypeNode` 本身是 `ref`，但运行时需检测循环）

### TypeNode 示例

```yaml
# 标量
version:
  type: string
  pattern: '^\d+\.\d+\.\d+$'

# 引用本地命名类型
fields:
  type: array
  of: { type: ref, ref: FieldDef }

# 引用跨文档类型
theme:
  type: ref
  ref: "shared:common-types#Theme"
  notNull: false

# union
owner:
  type: union
  union:
    - { type: string }
    - { type: integer }
    - { type: dynamic }
  notNull: false

# dynamic
extra:
  type: map
  of: { type: dynamic }

# 内联 object
option:
  type: object
  fields:
    label: { type: string, required: true }
    value: { type: dynamic, required: true }

# additionalProperties: boolean
metadata:
  type: object
  additionalProperties: true

# additionalProperties: TypeNode
tags:
  type: object
  additionalProperties: { type: string }

customFieldDefs:
  type: object
  additionalProperties: { type: ref, ref: FieldDef }
```

### 所有类型位置

以下位置的值都是 `TypeNode` 对象（不是字符串）：

- `root`
- `types.<name>`
- `Field`
- `object.additionalProperties`（在 `boolean | TypeNode` 中）
- `array.of`
- `map.of`
- `union.union[]`

`ref.ref` 是唯一接受字符串的位置，因为它引用的是命名类型，不是类型位置本身。

### Field

`object.fields` 的值 = `TypeNode` 字段平铺 + 字段级字段：

| 字段 | 默认 | 说明 |
|---|---|---|
| `required` | `false` | 键是否必须出现 |
| `default` | — | 可选 |

```yaml
name:
  type: string
  required: true
  default: ""
  description: ...

fields:
  type: array
  of: { type: ref, ref: FieldDef }
  required: true
```

## targets
可选，默认 `{}`。`Map<Identifier, Target>`。

`targets` 的 key 必须是 `Identifier`（`^[A-Za-z_][A-Za-z0-9_]*$`）。

`targets` 声明哪些位置的值可以被引用。

```yaml
targets:
  state:
    source: /state
    selector: key

  group:
    source: /groups
    selector: field
    field: id

  node:
    source: ["/nodes", "/groups"]
    selector: field
    field: id

  schema:
    source: "shared:common-types#schemas"
    selector: field
    field: kind
```

字段：

- `source`：必填，三选一：
  1. `LocalPointer`：本地 JSON Pointer，正则 `^(?:/(?:[^~/]|~[01])*)+$`（至少一段；`~` 后只能接 `0` 或 `1`）
  2. `CrossTargetRef`：跨文档 `<specId>#<Identifier>`，正则 `^[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?#[A-Za-z_][A-Za-z0-9_]*$`；`specId` 必须出现在 `imports` 中（运行时检查）
  3. `LocalPointer[]`：本地 JSON Pointer 数组，`minItems: 1`
- `selector`：必填，`key | field`
- `field`：`Identifier`；`selector: field` 时必填，`selector: key` 时禁止出现

语义：

- `selector: key`：map 的 key 集合可被引用
- `selector: field`：list/tree 元素某字段的值集合可被引用

## refs
可选，默认 `[]`。`TargetRef[]`。

声明实例中哪些字段必须引用某个 `target`。

```yaml
refs:
  - path: "/**/relationships/*/targetId"
    target: state
    required: false
    valueKind: string

  - path: "/operations/*/groupId"
    target: group
    when:
      field: operation
      in: [joinGroup, leaveGroup]

  - path: "/operations/*/nodeId"
    target: node
    when:
      field: operation
      equals: refreshNode
```

字段：

- `path`：必填，`PathPattern`，以 `/` 开头的 JSON Pointer 通配。
  - 段可为 `**`、`*` 或普通段（普通段内 `~` 后只能接 `0` 或 `1`）
  - `*` 匹配任意一个 key 或数组索引，`**` 匹配任意深度
  - 正则：`^(?:/(?:\*\*|\*|(?:[^*~/]|~[01])+))+$`
- `target`：必填，`Identifier`，必须是本 spec `targets` 中的 key
- `required`：可选，默认 `false`
- `valueKind`：可选，默认 `string`，只能是：
  - `string`
  - `stringArray`
- `when`：可选，满足时本条才生效：
  - `field`：必填，`Identifier`，相对命中 `path` 的对象字段
  - `equals` / `in` / `exists` 三选一：
    - `equals`：任意值
    - `in`：数组，`minItems: 1`
    - `exists`：boolean

语义：

- 命中 `path` 的值是字符串时，必须在对应 `target` 中存在；
- `valueKind: stringArray` 时，数组中每个元素都要检查；
- `path` 的 `*`/`**` 展开后的节点若带 `when`，只有 `when` 满足才执行检查。

## constraints
可选，默认 `[]`。`Constraint[]`。

每条约束是一个对象，必须有判别字段 `kind`，且不允许额外字段。`kind` 固定为以下 7 种：

```text
unique | polymorphic | gate | inlineRef | stateMachine | conditional | unused
```

公共路径类型：

- `PathPattern`：以 `/` 开头的 JSON Pointer 通配，正则 `^(?:/(?:\*\*|\*|(?:[^*~/]|~[01])+))+$`
- `RelPathPattern`：不以 `/` 开头的相对路径通配，正则 `^(?:\*\*|\*|(?:[^*~/]|~[01])+)(?:/(?:\*\*|\*|(?:[^*~/]|~[01])+))*$`
- `FieldPath`：点分字段路径，正则 `^[a-z][A-Za-z0-9_]*(?:\.[a-z][A-Za-z0-9_]*)*$`
- `PartRef`：`part0` / `part1` ...，正则 `^part\d+$`
- `Identifier`：`^[A-Za-z_][A-Za-z0-9_]*$`
- `FieldName`：小驼峰（允许 `_`），正则 `^[a-z][A-Za-z0-9_]*$`

### unique

```yaml
- kind: unique
  path: "/nodes/**/id"       # PathPattern，必填
  scope: doc                 # doc | global，默认 doc
```

语义：路径收集的值在 scope 内唯一。

### polymorphic

```yaml
- kind: polymorphic
  target: "/**/attributes"   # PathPattern，必填
  by: kind                   # Identifier，必填
  table:
    target: schema            # Identifier，必填，必须是 targets 的 key
    propsType: typeDef        # RelPathPattern，必填
    defaults: defaults       # RelPathPattern，可选
  mergeDefaults: true        # boolean，默认 false
```

语义：对 `target` 命中的对象，取 `by` 字段值，去 `table.target` 按该值找条目，再取
`table.propsType` 指定字段中的 ADC `TypeNode` 校验命中对象；`mergeDefaults: true` 时合并
`table.defaults`。

`table.propsType` 指向的值必须是 ADC `TypeNode`，不是 JSON Schema。

### gate

```yaml
- kind: gate
  target: "/**/items"        # PathPattern，必填
  by: kind                   # Identifier，必填
  source: schema             # Identifier，必填，必须是 targets 的 key
  field: permissions.containsItems  # FieldPath，必填
  policy: allowWhenTrue      # allowWhenTrue | forbidWhenTrue | keysSubset | allowWhenContains
```

语义：对 `target` 命中的字段，按 `by` 查 `source` 中对应条目，取 `field` 值，按 `policy` 判断字段是否允许或键集合是否合法。

### inlineRef

```yaml
- kind: inlineRef
  target: "/roles/*/permissions/*"  # PathPattern，必填
  split: ":"                        # 单字符分隔符，minLength 1，maxLength 1
  parts:                            # minItems 1
    - index: 0                      # integer >= 0，必填
      target: resource              # Identifier，必填
      field: name                   # Identifier，可选
    - index: 1
      target: resource
      field: operations
      relative: part0               # PartRef，可选
```

语义：按 `split` 拆字符串，`parts` 逐段查 `target`；`relative` 支持从前面段解析出的对象继续查字段。

### stateMachine

```yaml
- kind: stateMachine
  target: "/enums/*"         # PathPattern，必填
  values: values             # RelPathPattern，必填
  state: state               # RelPathPattern，必填
  initial: initial           # RelPathPattern，必填
  from: transitions/*/from   # RelPathPattern，必填
  to: transitions/*/to       # RelPathPattern，必填
```

语义：对 `target` 命中的对象，`initial` 和所有 `from` / `to` 必须在 `values` 集合内。

### conditional

```yaml
- kind: conditional
  when:                      # CondWhen，必填
    path: "/entities/*/fields/*/type"   # PathPattern，必填
    equals: enum             # equals / in / exists 三选一
  then:                      # Constraint[]，minItems 1
    - kind: unique
      path: "/entities/*/table"
```

语义：`when` 满足时执行 `then` 中的约束。`then` 里的约束可递归包含 `conditional` 及任意内置 7 种 `kind`。

### unused

```yaml
- kind: unused
  path: "/permissions/*"     # PathPattern，必填
  refs: [permission]         # Identifier[]，minItems 1
```

语义：`path` 收集的值必须至少被 `refs` 中任一 target 引用一次，否则产生 warning。

严重级别：`warning`。其余 6 种约束违规为 `error`。

## extensions
可选，默认 `{}`。任意对象（`additionalProperties: true`）。

ADC Core 只做 YAML 解析后的原样保留，不校验内容。编辑器、生成器等扩展放在各自命名空间下：

```yaml
extensions:
  editor:
    defaultViewMode: outline
    paletteGroups: [basic, advanced]
  codegen:
    target: react
```

---

# any-dsl-core Structure

1. loader
   YAML → JS 对象（`{ source, doc, value }`）
   解析 imports、id 索引、宿主 mappings/specDirs、循环/重复检测

2. meta-validator
   ajv + adc.schema.yaml 校验 ADC 文件自身
   （全系统仅此一处使用 ajv）
   额外运行时检查（JSON Schema 静态表达不了）：
   - `types` 的 `ref.ref` 是否存在本 spec `types` 中；
   - `CrossTypeRef` / `CrossTargetRef` 的 `specId` 是否在 `imports` 中，`#` 后的名字是否 builtin（仅 CrossTypeRef）；
   - `refs` 的 `target`、`constraints` 的 `table.target` / `source` / `refs[]` 是否存在于 `targets`。

3. compiler
   ADC → IR（TypeNode 类型模型 + 规则表）
   不导出 structural JSON Schema
   跨文档引用以 `specId#targetName` / `specId#typeName` 保留，不在这里展开

4. structural validator
   自定义 walker，按 IR 的 TypeNode 遍历实例
   检查 `type / fields / required / additionalProperties / notNull /
   pattern / min / max / enum / const / union / ref / dynamic`

5. semantic runtime
   同一 walker 设施，执行：
   - refs 完整性
   - unique
   - polymorphic（按 discriminator 选择 ADC TypeNode 并递归 walk）
   - gate（查 capabilities + 判断字段是否允许）
   - inlineRef
   - stateMachine
   - conditional / unused
   输出统一诊断 `Issue[]`

6. generator adapter（可选）
   把 IR 交给各 DSL 的代码生成器

## walker 语义

- `dynamic`：不校验，直接返回。
- `notNull: true`（默认）：值为 `null` → `Issue{ code: "not-null" }`。
- `notNull: false`：值为 `null` 直接通过。
- `union`：逐个分支试，全失败 → 一条 `Issue{ code: "union-mismatch" }`，message 写「期望 X | Y，实际 Z」。
- `const`：不相等 → `const-mismatch`。
- `enum`：不在集合 → `enum-mismatch`。
- `ref`：本地查 `types`；跨文档查 loader 索引，切换 `TypeCtx` 继续 walk。
- `object`：检查 `required`、字段类型、`additionalProperties`。
- `array` / `map`：递归 `of`。

## Issue
```ts
interface Issue {
  severity: 'error' | 'warning'
  code: string          // kebab-case，无前缀
  message: string
  pointer?: string      // 实例或 ADC 文件中的 JSON Pointer
  source?: { file: string; line?: number; column?: number }
}
```

`severity` 只有 `error | warning`。不提供 `info / hint / log`。

Issue 是「数据违反规则」的结论；工具运行日志（加载了哪个文件、编译了多少类型、耗时多少）走 Logger，不进 `Issue[]`。

判断标准：能被 `pointer` 指到数据位置的归 Issue；指不到归 Log。

## 定位

`path → doc.getIn(path, true) → node.range[0] → doc.linePos(offset) → { line, column }`

- `required` 缺失：指到父对象末尾
- `additionalProperties` 多余键：指到该键所在行
- `union-mismatch` / `not-null`：指到命中节点自身

结构错误与语义错误产出同一个 `Issue` 形状，`code` 区分来源。

## loader 查找规则
`imports` 每项是目标 ADC 文件的 `id`。

固定顺序：

1. 已加载内存索引
2. 宿主配置 `mappings`
3. 宿主配置 `specDirs` 扫描 `*.adc.yaml`
4. 找不到 → `Issue{ code: "import-not-found" }`

同一 `id` 多文件 → `Issue{ code: "duplicate-spec-id" }`。

循环 import → `Issue{ code: "import-cycle" }`。

## 已移除的写法
以下不作为 ADC 字段或别名保留：

- `adc`
- `namespace`
- `requires`
- `regions`
- `node`
- `adc-package.yaml`
- `DIAG_*` 前缀
- `root-type` 别名
- `TypeNode` 的 `kind`（`TypeNode` 统一用 `type` 作数据类型判别器；`Constraint` 仍用 `kind` 作规则种类判别器）
- `any`（改名为 `dynamic`）
- `type: null`（改用 `notNull: false`）
- `union` 里的 `"null"` 字面量（改用 `notNull: false`）
- `dynamic.reason`（无法验证，不进语言层）
- structural JSON Schema 导出（第 4 层改用自定义 walker）
- `Issue` 的 `info / hint / log` 级别
- `TypeRef` 概念（所有类型位置统一为 `TypeNode` 对象）
- 字符串类型简写（`of: string`、`of: dynamic`、`of: DictEntry` 等，改用 `{ type: string }`、`{ type: dynamic }`、`{ type: ref, ref: DictEntry }`）
- `Type` 概念（`TypeRef | TypeNode` 的 union，统一为 `TypeNode`）
- `refs.valueKind` 的 `dotted` / `splitColon`（拆分引用改用 `constraints.inlineRef`）
