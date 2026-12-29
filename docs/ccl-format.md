# CCL 组件目录格式

CCL（Component Catalog）用 `.ccl.yaml` 文件声明组件类型及其 props 类型。每个 CCL 文件是一份
供 `ccl:components` spec 校验的文档，不是新的 spec。CCL spec 定义在
[`assets/schemas/ccl.adc.yaml`](../assets/schemas/ccl.adc.yaml)，只导入 ADC 核心 spec 的
`TypeNode`，不依赖 LDC 或 CRP。

## 文件结构

```yaml
componentDefs:
  - type: Badge
    version: 1
    label: 徽标
    category: 原子组件
    icon: badge
    capabilities:
      container: false
      layout: false
      atomic: true
      style: true
      bindable: false
      slots: []
      events: []
    defaults:
      text: 徽标
    propsType:
      type: object
      fields:
        text:
          type: string
          required: true
          extensions:
            x-ui:
              group: 内容
              widget: text
              order: 1
              label: 文案
        style:
          type: ref
          ref: Style
      additionalProperties: false
```

根对象只能包含 `componentDefs`（必填，数组）。每个文件可以声明一个或多个组件定义；Node
loader 只读取后缀为 `.ccl.yaml` 的文件，并按路径排序。

## ComponentDef 字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `type` | 是 | 组件类型名，匹配 `^[A-Z][A-Za-z0-9]*$` |
| `version` | 是 | 组件版本，大于等于 1 的整数 |
| `label` | 是 | 在组件面板/检查器中显示的名称 |
| `category` | 是 | 组件分组 |
| `overlay` | 否 | 是否为浮层组件；为 `true` 时只能作为 LDC `overlays` 的直接根节点，默认 `false` |
| `icon` | 否 | 图标标识 |
| `capabilities` | 是 | 组件能力声明，见下文 |
| `defaults` | 否 | 组件 props 默认值对象；与节点实际 props 合并后校验 |
| `propsType` | 是 | ADC `TypeNode`，描述组件 props 类型 |

`type` 在整个已加载组件目录中必须唯一；重复定义会产生 `duplicate-component-type`。
`additionalProperties` 为 `false`，不要给组件定义添加未声明字段。

`category` 只是组件面板的分组信息，不参与放置约束。需要约束放置位置时使用 `overlay`：
`overlay: true` 的组件只能出现在 LDC 的 `overlays` 顶层；`overlays` 的根节点也必须是这类组件，
普通组件可以出现在 `layout` 或浮层内部的 `children` / `slots` 中。
Studio 会把 `overlay: true` 的组件归入“浮层组件”分组；点击这类组件会创建浮层根节点，
不会被当作普通子节点拖入画布。

## capabilities

`capabilities` 本身必填，各能力字段可选：

| 字段 | 说明 |
| --- | --- |
| `container` | 是否允许 `children` 和无名称的 `<slot>`；为 `true` 时组件可以容纳子节点 |
| `layout` | 供工具判断布局类组件 |
| `atomic` | 供工具判断原子组件 |
| `style` | 表示组件是否支持样式 |
| `bindable` | 表示组件是否支持数据绑定 |
| `slots` | 具名插槽名称数组；CRP 的 `<slot name="...">` 必须与此处及绑定声明一致 |
| `events` | 事件名称数组（声明性元数据） |

## propsType 与内置类型

`propsType` 使用 ADC `TypeNode`，不是 JSON Schema。支持对象 `fields`、`required`、数组 `of`、
枚举、联合、`ref`、`dynamic`、`map`、`const` 等类型；通用语法见 `any-dsl-core` 的 ADC spec 文档。
props 的字段可以通过 `extensions.x-ui` 描述属性面板的分组、标签、控件和排序。

CCL spec 提供以下可复用本地类型：

| 类型 | 用途 |
| --- | --- |
| `Length` | 带单位的长度，如 `16px`、`1.5rem`、`100%` |
| `Color` | 3/6/8 位十六进制颜色 |
| `Style` | `background`、`color`、`fontSize`、`padding`、`margin`、`textAlign`、`display` 等常用样式 |
| `ActionRef` | 字符串动作 id，或 `{ label, action, when? }` 对象 |
| `ActionObject` | `ActionRef` 的对象形式 |
| `Field` | `{ name, label, widget, required?, options?, dict? }` |
| `Column` | `{ key, title, render?, dict? }` |

组件 props 通常用 `type: ref` 引用这些类型，例如 `ref: Style` 或 `ref: ActionRef`。

## 派生 props

某些 props 由可视化运行环境计算后注入，不能作为用户输入。这类字段在 `propsType` 中用
`extensions.x-derived: true` 标记；Studio 会隐藏它们，CRP 模板仍可将它们列入
`bindings.props` 并读取。当前内置组件中只有 Table 声明了派生字段：

| 组件 | 派生 props | 含义 |
| --- | --- | --- |
| `Table` | `rows` | 根据绑定数据计算出的行数组 |
| `Table` | `total` | 行数 |

## 组件目录与校验

- Node 使用 `loadComponentCatalogFiles(directory)` 或 `loadComponentCatalog(directory)` 加载目录。
- 浏览器调用方把目录 YAML 作为 `componentCatalogs` 传入 `validateLdcProjectSource`。
- LDC checker 会先按 CCL spec 校验目录，再把组件定义交给 LDC 的 props 多态约束。
- LDC 节点的 `type` 必须存在于组件目录；节点的 `children` 与 `slots` 受上面的 capability 约束。
- CRP 的 `bindings.props` 必须是此组件 `propsType` 中已声明的字段；`bindings.slots` 必须是
  `capabilities.slots` 的子集。

新增可渲染组件通常需要同时准备 CCL 组件定义和
[CRP](./crp-template-syntax.md) 渲染包；只增加 CCL 定义即可让项目通过结构校验，但不会自动
获得可视化模板。
