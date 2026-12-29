# LDC 项目文件格式

本文说明 `.ldc.yaml` 项目文件如何编写。LDC spec 定义在
[`assets/schemas/ldc.adc.yaml`](../assets/schemas/ldc.adc.yaml)，spec id 为 `ldc:schema`；
组件和渲染包分别由 [CCL](./ccl-format.md) 与 [CRP](./crp-template-syntax.md) 提供。

## 最小示例

```yaml
ldc_version: "0.2.0"
version: "1.0.0"
meta:
  name: user-demo
  title: 用户示例
permissions:
  - user:read
state:
  list:
    source: api.user.list
    params: { pageSize: 20 }
    default: []
    autoLoad: true
  form:
    source: api.user.form
    default: { name: "" }
dicts:
  status:
    - { label: 待付款, value: 0, color: orange }
    - { label: 已付款, value: 1, color: green }
renderers:
  Button:
    package: builtin:button
    version: "2.0.0"
    variant: primary
actions:
  openForm:
    type: openOverlay
    to: formModal
  closeForm:
    type: closeOverlay
    to: formModal
  search:
    type: call
    api: api.user.search
layout:
  id: page
  type: Row
  props: {}
  children:
    - id: bar
      type: FilterBar
      props:
        fields:
          - { name: kw, label: 关键字, widget: Input }
        actions:
          - { label: 新建, action: openForm }
    - id: table
      type: Table
      props:
        bind: list
        columns:
          - { key: name, title: 姓名 }
          - { key: status, title: 状态, dict: status }
        rowActions:
          - { label: 编辑, action: openForm }
overlays:
  - id: formModal
    type: Modal
    props: { title: 编辑用户 }
    children:
      - id: form
        type: Form
        props:
          bind: form
          fields:
            - { name: name, label: 姓名, widget: Input }
```

## 顶层字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `ldc_version` | 是 | LDC 契约版本，格式为 `x.y.z`，当前示例为 `0.2.0` |
| `version` | 是 | 项目文件自身版本，格式为 `x.y.z` |
| `meta` | 是 | 元信息；`name` 必填，可包含 `title`、`description`、`author`、`tags`、`style` 等字段，额外字段允许保留 |
| `permissions` | 否 | 权限字符串数组 |
| `state` | 否 | 数据源或界面状态表，key 为状态 id |
| `layout` | 是 | 文档流中的根节点，单个 LDC 节点 |
| `overlays` | 否 | 浮层节点数组；不参与文档流，按节点 id 被动作引用；根节点必须是 `overlay: true` 的组件 |
| `actions` | 否 | 动作定义表，key 为动作 id |
| `dicts` | 否 | 字典表；每个字典是 `{ label, value, color? }` 数组 |
| `renderers` | 否 | 组件类型到渲染包（package/version/variant）的选择表 |

顶层对象的 `additionalProperties` 为 `false`；除 `meta` 外不要在顶层随意增加字段。

## 状态、字典和动作

### state

```yaml
state:
  list:
    source: api.user.list       # 必填
    params: { pageSize: 20 }    # 可选
    default: []                 # 可选，任意结构
    lazy: false                 # 可选
    autoLoad: true              # 可选
```

`source` 必填；`params` 是对象；`default` 可以是任意结构；`lazy`、`autoLoad` 是布尔值。
数据源的实际协议不在 LDC 核心层解释。

### dicts

```yaml
dicts:
  status:
    - { label: 待付款, value: 0, color: orange }
    - { label: 已付款, value: 1, color: green }
```

每一项的 `label` 和 `value` 必填，`color` 可选；`value` 可以是任意类型。
组件 props 中的 `dict` 字段通过 key 引用这里的字典。

### actions

`actions` 的每一项都是下列六种动作之一：

| `type` | 必填字段 | 可选字段 |
| --- | --- | --- |
| `openOverlay` | `to` | `params` |
| `closeOverlay` | — | `to` |
| `confirm` | `message` | `onOk`、`onCancel`（均为动作定义） |
| `call` | `api` | `params`、`then`（字符串或动作定义） |
| `reload` | — | `target` |
| `navigate` | `to` | — |

`openOverlay.to` 和 `closeOverlay.to` 应指向 `overlays` 里的节点 id。组件 props 中也可以直接写
动作引用，例如 `{ label: 查看, action: openForm }`；`action` 指向上面 `actions` 的 key。

## 节点与组件

一个 LDC 节点的基础字段如下：

```yaml
id: cardHeader                 # 必填；字符串，节点内唯一
type: Card                     # 必填；对应 CCL 中 componentDefs[].type
props:
  title: 卡片标题              # 由组件 propsType 校验
children:                      # 仅 container 组件可有
  - id: cardBody
    type: Alert
    props: { message: 内容 }
slots:                         # key 必须是组件 capabilities.slots 声明的名字
  footer:
    - id: footerTip
      type: Typography
      props: { text: 底部 }
visible: true                  # 可选；布尔值或字符串
```

- `type` 必须能在已加载的 Component Catalog 中找到。
- `props` 会按 CCL 的 `propsType` 递归校验；组件默认 `defaults` 与节点 `props` 合并后参与校验。
- 只有 `capabilities.container: true` 的组件可以有 `children`；未声明容器的组件添加子节点会报错。
- `slots` 的 key 必须属于组件的 `capabilities.slots`；具名插槽中的内容仍然按 LDC 节点递归校验。
- `visible` 的字符串形式由消费端或 Studio 解释，LDC 核心只检查类型。
- `layout` 树内节点 id 唯一，`overlays` 数组内节点 id 唯一；当前约束分别作用于这两个区域。
- `overlays` 每项的根节点必须使用 CCL 中标记 `overlay: true` 的组件（当前内置为 `Modal`、`Drawer`）；
  标记了 `overlay: true` 的组件不能出现在 `layout` 树中，也不能出现在其他浮层的 `children` 或 `slots` 中。

## 引用校验

`ldc.adc.yaml` 当前声明了以下引用路径：

- `props` 任意深度的 `bind` 字符串 → `state` 的 key（通常用于绑定数据源）。
- `props` 任意深度的 `dict` 字符串 → `dicts` 的 key。
- `props` 下的 `actions[].action` 与 `rowActions[].action` → `actions` 的 key（对象形式动作引用）。
- `actions` 顶层动作的 `to` → `overlays[].id`，且仅对 `openOverlay` / `closeOverlay` 生效。
- 各节点的 `type` → CCL 的 `componentDefs[].type`。

嵌套在 `call.then`、`confirm.onOk` 等动作内部的其他动作目前不由上述路径统一做 overlay 引用检查；
编写时应确保引用有效。

## 渲染包选择

`renderers` 用于为某个组件类型选择渲染包版本和变体：

```yaml
renderers:
  Card:
    package: builtin:card
    version: "2.0.0"
    variant: outlined
```

`package`、`version`、`variant` 均必填。校验器会检查：

- 组件类型存在；
- 选中的 package/version 已加载；
- package 声明的 `component.type` 与该组件类型一致；
- variant 在 package 的 `variants` 中存在。

未选择渲染包的组件仍可参与 LDC/CCL 校验；可视化渲染器可以回退到内置占位显示。

## 校验入口

Node：

```ts
import { validateLdcProjectFile } from 'layout-dsl-core';

const result = await validateLdcProjectFile('./layout.ldc.yaml', {
  rootDir: process.cwd(),
});
```

浏览器（调用方提供 YAML 源文本，不访问文件系统）：

```ts
import { validateLdcProjectSource } from 'layout-dsl-core/browser';

const result = validateLdcProjectSource({
  project: { fileName: 'layout.ldc.yaml', source: yaml },
  specs: bundledAdcLdcCclCrpSpecSources,
  componentCatalogs: bundledComponentCatalogSources,
});
```

也可以运行 CLI：

```sh
npm run validate:ldc -- test/projects/example.ldc.yaml
```

完整的格式、字段和校验错误会出现在 `result.issues` 中；每条 issue 包含 `code`、`message` 和定位信息。
