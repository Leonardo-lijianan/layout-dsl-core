# *.adc.yaml文件结构
```yaml
adc-version: "0.1"          # 必需，x.x
id: "ldc:layout-dsl-core"   # 必需，<namespace>:<name>
version: "1.0.0"            # 必需，spec 自身 semver，x.y.z
root: { ... }               # 必需，文档根类型，内联 TypeNode
imports: []                 # 可选，默认 []
types: {}                   # 可选，默认 {}
targets: {}                 # 可选，默认 {}
refs: []                    # 可选，默认 []
constraints: []             # 可选，默认 []
extensions: {}              # 可选，默认 {}
```

## adc-version
格式：`x.x`

正则：`^\d+\.\d+$`

只写 `x.x`，不写 patch。`adc` 不作为别名保留。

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

`root` 必须是内联 `TypeNode` 对象，不能写成其他类型位置那样的引用形式。需要递归或复用的类型放入 `types`，通过 `{ type: ref, ref: TypeName }` 引用。

## imports
可选，默认 `[]`。

每项是目标 ADC 文件的 `id`，格式同 `id` 规则，不是文件路径、不是包名。

```yaml
imports:
  - "cds:component-defs"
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
可选，默认 `{}`。`Map<string, TypeNode>`。

### TypeNode

**所有类型位置的值永远是 `TypeNode` 对象，必须带 `type`。** 不存在字符串简写形式。

`type` 固定为以下 12 种之一：

```text
object | array | map | union | enum | const | ref |
string | number | integer | boolean | dynamic
```

各 `type` 的字段：

| type | 字段 |
|---|---|
| `object` | `fields?: Map<string, Field>`、`additionalProperties?: boolean \| TypeNode` |
| `array` | `of: TypeNode` 必填、`minItems?: integer`、`maxItems?: integer` |
| `map` | `of: TypeNode` 必填 |
| `union` | `union: TypeNode[]` 必填，minItems 1 |
| `enum` | `enum: any[]` 必填，minItems 1 |
| `const` | `const: any` 必填 |
| `ref` | `ref: string` 必填 |
| `string` | `pattern?: string`、`minLength?: integer`、`maxLength?: integer` |
| `number` / `integer` | `minimum?: number`、`maximum?: number` |
| `boolean` | 无 |
| `dynamic` | 无 |

所有 `type` 都额外允许：

| 字段 | 默认 | 说明 |
|---|---|---|
| `notNull` | `true` | `false` 表示该类型的值可以是 `null` |
| `description` | — | 可选 |
| `extensions` | — | 可选 |

`notNull` 与 `required` 正交：

| `required` | `notNull` | 语义 |
|---|---|---|
| `true` | `true` | 键必须出现，值必须非 null |
| `true` | `false` | 键必须出现，值可以是 null |
| `false` | `true` | 键可省略；出现时必须非 null |
| `false` | `false` | 键可省略；出现时可以是 null |

### ref.ref

`type: ref` 时 `ref` 字段是字符串。合法值：

- `types` 中的类型名，不能与 builtin 冲突
- 跨文档类型：`<specId>#<typeName>`，`specId` 必须出现在 `imports` 中

不接受 builtin 名（`string` / `number` / `integer` / `boolean` / `dynamic`）——这些直接写对应 `type` 即可。

`ref` 字段值不能是另一个 `ref`，不能指向自身以外的 `ref` 链中间的占位——但允许 `ref` 指向的 `TypeNode` 自身再是 `ref`，形成命名类型链。

### TypeNode 的示例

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
可选，默认 `{}`。`Map<string, Target>`。

`targets` 声明哪些位置的值可以被引用。

```yaml
targets:
  state:
    source: /state
    selector: key

  overlay:
    source: /overlays
    selector: field
    field: id

  node:
    source: ["/layout", "/overlays"]
    selector: field
    field: id

  component:
    source: "cds:component-defs#componentDefs"
    selector: field
    field: type
```

字段：

- `source`：必填。JSON Pointer、JSON Pointer 数组，或跨文档 `<specId>#<targetName>`。`specId` 必须出现在 `imports` 中。
- `selector`：必填，`key | field`
- `field`：`selector: field` 时必填

语义：

- `selector: key`：map 的 key 集合可被引用
- `selector: field`：list/tree 元素某字段的值集合可被引用

## refs
可选，默认 `[]`。`TargetRef[]`。

声明实例中哪些字段必须引用某个 `target`。

```yaml
refs:
  - path: "/**/props/bind"
    target: state
    required: false
    valueKind: string

  - path: "/actions/*/to"
    target: overlay
    when:
      field: type
      in: [openOverlay, closeOverlay]

  - path: "/actions/*/target"
    target: node
    when:
      field: type
      equals: reload
```

字段：

- `path`：必填，JSON Pointer 通配。`*` 匹配任意一个 key 或数组索引，`**` 匹配任意深度。
- `target`：必填，`targets` 中的 key
- `required`：可选，默认 `false`
- `valueKind`：可选，默认 `string`
  - `string`
  - `stringArray`
  - `dotted`
  - `splitColon`
- `when`：可选，满足时本条才生效
  - `field`：相对命中 `path` 的对象字段
  - `equals` / `in` / `exists` 三选一

语义：命中 `path` 的值是字符串时，必须在对应 `target` 中存在；`valueKind: stringArray` 时每个元素都要检查。

## constraints
可选，默认 `[]`。固定 7 种 `kind`。

### unique

```yaml
- kind: unique
  path: "/layout/**/id"
  scope: doc                 # doc | global，默认 doc
```

语义：路径收集的值在 scope 内唯一。

### polymorphic

```yaml
- kind: polymorphic
  target: "/**/props"
  by: type
  table:
    target: component
    schema: propsSchema
    defaults: defaults       # 可选
  mergeDefaults: true        # 可选，默认 false
```

语义：对 `target` 命中的对象，取 `by` 字段值，去 `table.target` 按该值找条目，取 `table.schema` 字段的 schema（ADC `TypeNode`）校验对象本身；`mergeDefaults: true` 时合并 `table.defaults`。

`table.schema` 指向的值必须是 ADC `TypeNode`，不能是 JSON Schema。

### gate

```yaml
- kind: gate
  target: "/**/children"
  by: type
  source: component
  field: capabilities.container
  policy: allowWhenTrue      # allowWhenTrue | forbidWhenTrue | keysSubset | allowWhenContains
```

语义：对 `target` 命中的字段，按 `by` 查 `source` 中对应条目，取 `field` 值，按 `policy` 判断字段是否允许或键集合是否合法。

### inlineRef

```yaml
- kind: inlineRef
  target: "/roles/*/permissions/*"
  split: ":"
  parts:
    - index: 0
      target: resource
      field: name
    - index: 1
      target: resource
      field: operations
      relative: part0        # 可选
```

语义：按 `split` 拆字符串，`parts` 逐段查 `target`；`relative` 支持从前面段解析出的对象继续查字段。

### stateMachine

```yaml
- kind: stateMachine
  target: "/enums/*"
  values: values
  state: state
  initial: initial
  from: transitions/*/from
  to: transitions/*/to
```

语义：对 `target` 命中的对象，`initial` 和所有 `from` / `to` 必须在 `values` 集合内。

### conditional

```yaml
- kind: conditional
  when:
    path: "/entities/*/fields/*/type"
    equals: enum
  then:
    - kind: unique
      path: "/entities/*/table"
```

语义：`when` 满足时执行 `then` 中的约束。

### unused

```yaml
- kind: unused
  path: "/permissions/*"
  refs: [permission]
```

语义：`path` 收集的值必须至少被 `refs` 中任一 target 引用一次，否则产生 warning。

严重级别：`warning`。

## extensions
可选，默认 `{}`。任意对象。

ADC Core 只做 YAML 解析后的原样保留，不校验内容。编辑器、生成器等扩展放在各自命名空间下：

```yaml
extensions:
  editor:
    defaultViewMode: outline
    paletteGroups: [layout, form, data]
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
   - polymorphic（动态查 CDS + 取 propsSchema 的 ADC TypeNode + 递归 walk）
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

## CDS 的 propsSchema
`componentDef.propsSchema` 的值是 ADC `TypeNode`，不是 JSON Schema。

`polymorphic` 校验 `props` 时直接取该 TypeNode，换用 CDS 的 `types` 表继续 walk，不经过任何 JSON Schema 转换。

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
- `kind`（统一用 `type` 作 discriminator）
- `any`（改名为 `dynamic`）
- `type: null`（改用 `notNull: false`）
- `union` 里的 `"null"` 字面量（改用 `notNull: false`）
- `dynamic.reason`（无法验证，不进语言层）
- structural JSON Schema 导出（第 4 层改用自定义 walker）
- `Issue` 的 `info / hint / log` 级别
- `TypeRef` 概念（所有类型位置统一为 `TypeNode` 对象）
- 字符串类型简写（`of: string`、`of: dynamic`、`of: DictEntry` 等，改用 `{ type: string }`、`{ type: dynamic }`、`{ type: ref, ref: DictEntry }`）
- `Type` 概念（`TypeRef | TypeNode` 的 union，统一为 `TypeNode`）


# example

```yaml
$schema: https://json-schema.org/draft/2020-12/schema
$id: adc:core
$comment: "0.1"
type: object
required: [ adc-version, id, version, root ]

properties:
  adc-version: { type: string, pattern: '^\d+\.\d+$' } # x.y
  id:          { type: string, pattern: '^[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?$' } # <namespace>:<name>
  version:     { type: string, pattern: '^\d+\.\d+\.\d+$' } # x.y.z
  root:        { $ref: "#/$defs/TypeNode" }
  imports:
    type: array
    uniqueItems: true
    items: { type: string, pattern: '^[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?$' }
  types:
    type: object
    additionalProperties: { $ref: "#/$defs/TypeNode" }
  targets:
    type: object
    additionalProperties: { $ref: "#/$defs/Target" }
  refs:
    type: array
    items: { $ref: "#/$defs/TargetRef" }
  constraints:
    type: array
    items: { $ref: "#/$defs/Constraint" }
  extensions:
    type: object
    additionalProperties: true

additionalProperties: false

$defs:

  # ============================================================
  # TypeNode / Field
  # ============================================================

  TypeNode:
    allOf:
      - $ref: "#/$defs/TypeNodeCore"
    unevaluatedProperties: false

  Field:
    allOf:
      - $ref: "#/$defs/TypeNodeCore"
      - type: object
        properties:
          required: { type: boolean, default: false }
          default: {}
    unevaluatedProperties: false

  TypeNodeCore:
    type: object
    required: [ type ]
    properties:
      type:
        enum:
          - object
          - array
          - map
          - union
          - enum
          - const
          - ref
          - string
          - number
          - integer
          - boolean
          - dynamic
      notNull:     { type: boolean, default: true }
      description: { type: string }
      extensions:  { type: object, additionalProperties: true }
    allOf:
      - if:   { properties: { type: { const: object } }, required: [ type ] }
        then:
          properties:
            fields:
              type: object
              additionalProperties: { $ref: "#/$defs/Field" }
            additionalProperties:
              oneOf:
                - { type: boolean }
                - { $ref: "#/$defs/TypeNode" }

      - if:   { properties: { type: { const: array } }, required: [ type ] }
        then:
          required: [ of ]
          properties:
            of:       { $ref: "#/$defs/TypeNode" }
            minItems: { type: integer, minimum: 0 }
            maxItems: { type: integer, minimum: 0 }

      - if:   { properties: { type: { const: map } }, required: [ type ] }
        then:
          required: [ of ]
          properties:
            of: { $ref: "#/$defs/TypeNode" }

      - if:   { properties: { type: { const: union } }, required: [ type ] }
        then:
          required: [ union ]
          properties:
            union:
              type: array
              minItems: 1
              items: { $ref: "#/$defs/TypeNode" }

      - if:   { properties: { type: { const: enum } }, required: [ type ] }
        then:
          required: [ enum ]
          properties:
            enum: { type: array, minItems: 1 }

      - if:   { properties: { type: { const: const } }, required: [ type ] }
        then:
          required: [ const ]
          properties:
            const: {}

      - if:   { properties: { type: { const: ref } }, required: [ type ] }
        then:
          required: [ ref ]
          properties:
            ref:
              type: string
              minLength: 1
              pattern: '^(?:[A-Za-z_][A-Za-z0-9_]*|[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?#[A-Za-z_][A-Za-z0-9_]*)$'

      - if:   { properties: { type: { const: string } }, required: [ type ] }
        then:
          properties:
            pattern:   { type: string }
            minLength: { type: integer, minimum: 0 }
            maxLength: { type: integer, minimum: 0 }

      - if:   { properties: { type: { enum: [ number, integer ] } }, required: [ type ] }
        then:
          properties:
            minimum: { type: number }
            maximum: { type: number }

  # ============================================================
  # targets / refs
  # ============================================================

  Target:
    type: object
    required: [ source, selector ]
    additionalProperties: false
    properties:
      source:
        oneOf:
          - { type: string, minLength: 1 }
          - type: array
            minItems: 1
            items: { type: string, minLength: 1 }
      selector: { enum: [ key, field ] }
      field:    { type: string, minLength: 1 }
    if:   { properties: { selector: { const: field } } }
    then: { required: [ field ] }

  TargetRef:
    type: object
    required: [ path, target ]
    additionalProperties: false
    properties:
      path:      { type: string, minLength: 1 }
      target:    { type: string, minLength: 1 }
      required:  { type: boolean, default: false }
      valueKind: { enum: [ string, stringArray, dotted, splitColon ], default: string }
      when:      { $ref: "#/$defs/When" }

  When:
    type: object
    required: [ field ]
    additionalProperties: false
    properties:
      field:  { type: string, minLength: 1 }
      equals: {}
      in:     { type: array }
      exists: { type: boolean }
    oneOf:
      - { required: [ equals ] }
      - { required: [ in ] }
      - { required: [ exists ] }

  # ============================================================
  # constraints
  # ============================================================

  Constraint:
    oneOf:
      - { $ref: "#/$defs/ConstraintUnique" }
      - { $ref: "#/$defs/ConstraintPolymorphic" }
      - { $ref: "#/$defs/ConstraintGate" }
      - { $ref: "#/$defs/ConstraintInlineRef" }
      - { $ref: "#/$defs/ConstraintStateMachine" }
      - { $ref: "#/$defs/ConstraintConditional" }
      - { $ref: "#/$defs/ConstraintUnused" }

  ConstraintUnique:
    type: object
    required: [ kind, path ]
    additionalProperties: false
    properties:
      kind:  { const: unique }
      path:  { type: string, minLength: 1 }
      scope: { enum: [ doc, global ], default: doc }

  ConstraintPolymorphic:
    type: object
    required: [ kind, target, by, table ]
    additionalProperties: false
    properties:
      kind:   { const: polymorphic }
      target: { type: string, minLength: 1 }
      by:     { type: string, minLength: 1 }
      table:  { $ref: "#/$defs/PolymorphicTable" }
      mergeDefaults: { type: boolean, default: false }

  PolymorphicTable:
    type: object
    required: [ target, schema ]
    additionalProperties: false
    properties:
      target:   { type: string, minLength: 1 }
      schema:   { type: string, minLength: 1 }
      defaults: { type: string, minLength: 1 }

  ConstraintGate:
    type: object
    required: [ kind, target, by, source, field, policy ]
    additionalProperties: false
    properties:
      kind:   { const: gate }
      target: { type: string, minLength: 1 }
      by:     { type: string, minLength: 1 }
      source: { type: string, minLength: 1 }
      field:  { type: string, minLength: 1 }
      policy: { enum: [ allowWhenTrue, forbidWhenTrue, keysSubset, allowWhenContains ] }

  ConstraintInlineRef:
    type: object
    required: [ kind, target, split, parts ]
    additionalProperties: false
    properties:
      kind:   { const: inlineRef }
      target: { type: string, minLength: 1 }
      split:  { type: string, minLength: 1 }
      parts:
        type: array
        minItems: 1
        items: { $ref: "#/$defs/InlineRefPart" }

  InlineRefPart:
    type: object
    required: [ index, target ]
    additionalProperties: false
    properties:
      index:    { type: integer, minimum: 0 }
      target:   { type: string, minLength: 1 }
      field:    { type: string, minLength: 1 }
      relative: { type: string, minLength: 1 }

  ConstraintStateMachine:
    type: object
    required: [ kind, target, values, state, initial, from, to ]
    additionalProperties: false
    properties:
      kind:    { const: stateMachine }
      target:  { type: string, minLength: 1 }
      values:  { type: string, minLength: 1 }
      state:   { type: string, minLength: 1 }
      initial: { type: string, minLength: 1 }
      from:    { type: string, minLength: 1 }
      to:      { type: string, minLength: 1 }

  ConstraintConditional:
    type: object
    required: [ kind, when, then ]
    additionalProperties: false
    properties:
      kind: { const: conditional }
      when: { $ref: "#/$defs/CondWhen" }
      then:
        type: array
        minItems: 1
        items: { $ref: "#/$defs/Constraint" }

  CondWhen:
    type: object
    required: [ path ]
    additionalProperties: false
    properties:
      path:   { type: string, minLength: 1 }
      equals: {}
      in:     { type: array }
      exists: { type: boolean }
    oneOf:
      - { required: [ equals ] }
      - { required: [ in ] }
      - { required: [ exists ] }

  ConstraintUnused:
    type: object
    required: [ kind, path, refs ]
    additionalProperties: false
    properties:
      kind: { const: unused }
      path: { type: string, minLength: 1 }
      refs:
        type: array
        minItems: 1
        items: { type: string, minLength: 1 }
```

```yaml
# v2.0!

$schema: https://json-schema.org/draft/2020-12/schema
$id: adc:core
$comment: "0.1"
type: object
required: [ adc-version, id, version, root ]
additionalProperties: false

properties:
  adc-version: { type: string, pattern: '^\d+\.\d+$' } # x.y
  id:          { $ref: "#/$defs/specId" } # <namespace>:<name>
  version:     { type: string, pattern: '^\d+\.\d+\.\d+$' } # x.y.z
  root:        { $ref: "#/$defs/TypeNode" }
  imports:
    type: array
    uniqueItems: true
    items: { $ref: "#/$defs/specId" }
  types:
    type: object
    propertyNames:
      allOf:
        - { pattern: '^[A-Za-z_][A-Za-z0-9_]*$' }
        - { not: { enum: [ object, array, map, union, enum, const, ref, string, number, integer, boolean, dynamic ] } }
    additionalProperties: { $ref: "#/$defs/TypeNode" }
  targets:
    type: object
    additionalProperties: { $ref: "#/$defs/Target" }
  refs:
    type: array
    items: { $ref: "#/$defs/TargetRef" }
  constraints:
    type: array
    items: { $ref: "#/$defs/Constraint" }
  extensions:
    type: object
    additionalProperties: true

$defs:

  specId:
    type: string
    pattern: '^[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?$'

  # ============================================================
  # TypeNode / Field
  # ============================================================

  TypeBase:
    type: object
    required: [ type ]
    properties:
      type:
        enum: [ object, array, map, union, enum, const, ref, string, number, integer, boolean, dynamic ]
      notNull:     { type: boolean, default: true }
      description: { type: string }
      extensions:  { type: object, additionalProperties: true }

  TypeNode:
    allOf:
      - $ref: "#/$defs/TypeBase"
      - oneOf:
          - $ref: "#/$defs/TypeObject"
          - $ref: "#/$defs/TypeArray"
          - $ref: "#/$defs/TypeMap"
          - $ref: "#/$defs/TypeUnion"
          - $ref: "#/$defs/TypeEnum"
          - $ref: "#/$defs/TypeConst"
          - $ref: "#/$defs/TypeRef"
          - $ref: "#/$defs/TypeString"
          - $ref: "#/$defs/TypeNumber"
          - $ref: "#/$defs/TypeBoolean"
          - $ref: "#/$defs/TypeDynamic"
    unevaluatedProperties: false

  Field:
    allOf:
      - $ref: "#/$defs/TypeBase"
      - oneOf:
          - $ref: "#/$defs/TypeObject"
          - $ref: "#/$defs/TypeArray"
          - $ref: "#/$defs/TypeMap"
          - $ref: "#/$defs/TypeUnion"
          - $ref: "#/$defs/TypeEnum"
          - $ref: "#/$defs/TypeConst"
          - $ref: "#/$defs/TypeRef"
          - $ref: "#/$defs/TypeString"
          - $ref: "#/$defs/TypeNumber"
          - $ref: "#/$defs/TypeBoolean"
          - $ref: "#/$defs/TypeDynamic"
      - type: object
        properties:
          required: { type: boolean, default: false }
          default: {}
    unevaluatedProperties: false

  TypeObject:
    properties:
      type: { const: object }
      fields:
        type: object
        additionalProperties: { $ref: "#/$defs/Field" }
      additionalProperties:
        oneOf:
          - { type: boolean }
          - { $ref: "#/$defs/TypeNode" }

  TypeArray:
    required: [ of ]
    properties:
      type: { const: array }
      of:       { $ref: "#/$defs/TypeNode" }
      minItems: { type: integer, minimum: 0 }
      maxItems: { type: integer, minimum: 0 }

  TypeMap:
    required: [ of ]
    properties:
      type: { const: map }
      of:   { $ref: "#/$defs/TypeNode" }

  TypeUnion:
    required: [ union ]
    properties:
      type: { const: union }
      union:
        type: array
        minItems: 1
        items: { $ref: "#/$defs/TypeNode" }

  TypeEnum:
    required: [ enum ]
    properties:
      type: { const: enum }
      enum: { type: array, minItems: 1 }

  TypeConst:
    required: [ const ]
    properties:
      type: { const: const }
      const: {}

  TypeRef:
    required: [ ref ]
    properties:
      type: { const: ref }
      ref:
        type: string
        minLength: 1
        pattern: '^(?:[A-Za-z_][A-Za-z0-9_]*|[a-z]([a-z0-9-]*[a-z0-9])?:[a-z]([a-z0-9-]*[a-z0-9])?#[A-Za-z_][A-Za-z0-9_]*)$'

  TypeString:
    properties:
      type: { const: string }
      pattern:   { type: string }
      minLength: { type: integer, minimum: 0 }
      maxLength: { type: integer, minimum: 0 }

  TypeNumber:
    properties:
      type: { enum: [ number, integer ] }
      minimum: { type: number }
      maximum: { type: number }

  TypeBoolean:
    properties:
      type: { const: boolean }

  TypeDynamic:
    properties:
      type: { const: dynamic }

  # ============================================================
  # targets / refs
  # ============================================================

  Target:
    type: object
    required: [ source, selector ]
    additionalProperties: false
    properties:
      source:
        oneOf:
          - { type: string, minLength: 1 }
          - type: array
            minItems: 1
            items: { type: string, minLength: 1 }
      selector: { enum: [ key, field ] }
      field:    { type: string, minLength: 1 }
    oneOf:
      - { properties: { selector: { const: field } }, required: [ field ] }
      - { properties: { selector: { const: key }, field: false } }

  TargetRef:
    type: object
    required: [ path, target ]
    additionalProperties: false
    properties:
      path:      { type: string, minLength: 1 }
      target:    { type: string, minLength: 1 }
      required:  { type: boolean, default: false }
      valueKind: { enum: [ string, stringArray, dotted, splitColon ], default: string }
      when:      { $ref: "#/$defs/When" }

  When:
    type: object
    required: [ field ]
    additionalProperties: false
    properties:
      field:  { type: string, minLength: 1 }
      equals: {}
      in:     { type: array }
      exists: { type: boolean }
    oneOf:
      - { required: [ equals ] }
      - { required: [ in ] }
      - { required: [ exists ] }

  # ============================================================
  # constraints
  # ============================================================

  Constraint:
    oneOf:
      - { $ref: "#/$defs/ConstraintUnique" }
      - { $ref: "#/$defs/ConstraintPolymorphic" }
      - { $ref: "#/$defs/ConstraintGate" }
      - { $ref: "#/$defs/ConstraintInlineRef" }
      - { $ref: "#/$defs/ConstraintStateMachine" }
      - { $ref: "#/$defs/ConstraintConditional" }
      - { $ref: "#/$defs/ConstraintUnused" }

  ConstraintUnique:
    type: object
    required: [ kind, path ]
    additionalProperties: false
    properties:
      kind:  { const: unique }
      path:  { type: string, minLength: 1 }
      scope: { enum: [ doc, global ], default: doc }

  ConstraintPolymorphic:
    type: object
    required: [ kind, target, by, table ]
    additionalProperties: false
    properties:
      kind:   { const: polymorphic }
      target: { type: string, minLength: 1 }
      by:     { type: string, minLength: 1 }
      table:  { $ref: "#/$defs/PolymorphicTable" }
      mergeDefaults: { type: boolean, default: false }

  PolymorphicTable:
    type: object
    required: [ target, schema ]
    additionalProperties: false
    properties:
      target:   { type: string, minLength: 1 }
      schema:   { type: string, minLength: 1 }
      defaults: { type: string, minLength: 1 }

  ConstraintGate:
    type: object
    required: [ kind, target, by, source, field, policy ]
    additionalProperties: false
    properties:
      kind:   { const: gate }
      target: { type: string, minLength: 1 }
      by:     { type: string, minLength: 1 }
      source: { type: string, minLength: 1 }
      field:  { type: string, minLength: 1 }
      policy: { enum: [ allowWhenTrue, forbidWhenTrue, keysSubset, allowWhenContains ] }

  ConstraintInlineRef:
    type: object
    required: [ kind, target, split, parts ]
    additionalProperties: false
    properties:
      kind:   { const: inlineRef }
      target: { type: string, minLength: 1 }
      split:  { type: string, minLength: 1 }
      parts:
        type: array
        minItems: 1
        items: { $ref: "#/$defs/InlineRefPart" }

  InlineRefPart:
    type: object
    required: [ index, target ]
    additionalProperties: false
    properties:
      index:    { type: integer, minimum: 0 }
      target:   { type: string, minLength: 1 }
      field:    { type: string, minLength: 1 }
      relative: { type: string, minLength: 1 }

  ConstraintStateMachine:
    type: object
    required: [ kind, target, values, state, initial, from, to ]
    additionalProperties: false
    properties:
      kind:    { const: stateMachine }
      target:  { type: string, minLength: 1 }
      values:  { type: string, minLength: 1 }
      state:   { type: string, minLength: 1 }
      initial: { type: string, minLength: 1 }
      from:    { type: string, minLength: 1 }
      to:      { type: string, minLength: 1 }

  ConstraintConditional:
    type: object
    required: [ kind, when, then ]
    additionalProperties: false
    properties:
      kind: { const: conditional }
      when: { $ref: "#/$defs/CondWhen" }
      then:
        type: array
        minItems: 1
        items: { $ref: "#/$defs/Constraint" }

  CondWhen:
    type: object
    required: [ path ]
    additionalProperties: false
    properties:
      path:   { type: string, minLength: 1 }
      equals: {}
      in:     { type: array }
      exists: { type: boolean }
    oneOf:
      - { required: [ equals ] }
      - { required: [ in ] }
      - { required: [ exists ] }

  ConstraintUnused:
    type: object
    required: [ kind, path, refs ]
    additionalProperties: false
    properties:
      kind: { const: unused }
      path: { type: string, minLength: 1 }
      refs:
        type: array
        minItems: 1
        items: { type: string, minLength: 1 }

```
