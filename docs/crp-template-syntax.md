# CRP 渲染包与模板语法

CRP（Component Render Package）为某个 CCL 组件版本提供 HTML 模板、样式和静态资源。
每个 package 对应一个组件版本，通过 `package.crp.yaml` 描述，spec 为
[`crp:render-package`](../assets/schemas/crp.adc.yaml)。

## 目录结构

```text
my-package/
  package.crp.yaml
  templates/
    default.html
  styles/
    default.css
  assets/
    ...
```

`templates/`、`styles/` 和 `assets/` 的名字不强制，但路径必须是 package 内相对路径，
不能以 `/` 开头、不能含反斜杠、不能带协议，也不能通过 `..` 越出 package 根目录。

## package.crp.yaml

```yaml
crp_version: "0.2.0"
id: "demo:badge"
version: "1.0.0"
component:
  type: Badge
  version: 1
bindings:
  props:
    - text
    - style
  slots: []
defaultVariant: default
variants:
  default:
    label: 默认
    template: templates/default.html
    styles:
      - styles/default.css
```

### 清单字段

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `crp_version` | 是 | CRP 契约版本，`x.y.z` |
| `id` | 是 | package id，格式为 `namespace:name`；两段均以小写字母开头，后接小写字母、数字或连字符 |
| `version` | 是 | package 版本，`x.y.z` |
| `component` | 是 | `{ type, version }`；`type` 必须匹配一个 CCL 组件，`version` 必须与该组件版本相同 |
| `bindings` | 是 | `{ props, slots }`；均为字符串数组 |
| `defaultVariant` | 是 | 默认变体名，必须出现在 `variants` 中 |
| `variants` | 是 | 变体表；每一项为 `{ label, template, styles }` |

`bindings.props` 列出的名字必须是目标组件 `propsType` 中已声明的字段，模板只能读取这里列出的
props。`bindings.slots` 列出的名字必须是组件 `capabilities.slots` 的子集。旧版的
`bindings.children` 已移除，不要写入清单。

`templates` 和 `styles` 指向的文件都必须存在于 package 内；`styles` 数组可以为空。
CRP 不再使用 `data-crp-*` 属性。

## 模板语法

### 插值与转义

文本和属性中使用 `${...}`：

```html
<span title="${crp.text}">${crp.text}</span>
```

插值中只允许路径：

- `crp.<prop>` 读取 `bindings.props` 中声明的组件 prop；
- `item.<field>` 读取循环当前项；
- `index` 读取循环下标；
- `item[crp.key]` 或 `item[column.key]` 使用动态属性名；
- `$$` 表示字面量 `$`。

`${...}` 内不能写运算符、函数调用或拼接表达式。需要条件时使用下面的条件属性。

### 属性

普通属性可以直接插值：

```html
<a href="${crp.href}" target="_blank">${crp.text}</a>
```

布尔 HTML 属性使用同名 prop：

```html
<button disabled="${crp.disabled}">${crp.label}</button>
```

当 prop 按模板真值规则为假（如 `false`、`null`、`undefined`、空字符串、`0` 或空数组）时属性会被移除；为真时写入该属性。

`class` 可以使用静态命名。插值部分只允许直接引用 `crp.*` prop，且 prop 类型应为布尔、字符串或
枚举：

```html
<button class="btn ${crp.primary} ${crp.size}">${crp.label}</button>
```

布尔 prop 为真时生成 kebab-case 类名（`showIcon` → `show-icon`）；枚举/字符串 prop 生成
`size--small` 这类类名。静态类名保持原样。

`style` 必须是唯一的完整绑定：

```html
<div style="${crp.style}">...</div>
```

`crp.style` 的对象会在运行时通过 CSS 属性白名单写入内联样式。

### 列表循环

循环必须写在 `<template>` 元素上，源必须是数组类型的 `crp` prop：

```html
<ul>
  <template crp-each="${crp.items}">
    <li>${item.label} ${index}</li>
  </template>
</ul>
```

使用别名重命名循环项：

```html
<template crp-each="${crp.rows} as row">
  <span>${row.name}</span>
</template>
```

未写别名时循环项叫 `item`，下标叫 `index`。别名不能是 `crp` 或 `index`，也不能用
`crp-as` 旧属性。嵌套循环可以声明新别名；不声明时同样使用 `item`，内层会遮蔽外层的
`item`。

### 条件

`crp-if`、`crp-else-if`、`crp-else` 写在**同级相邻**元素上：

```html
<div crp-if="${crp.show} && ${crp.count} > 3">内容</div>
<div crp-else-if="${crp.count} > 0">等待</div>
<div crp-else>空</div>
```

条件支持 `${...}` 路径、字符串/数字/布尔/`null` 字面量、`!`、`==`、`!=`、`>`、`<`、`>=`、`<=`、
`&&`、`||` 和括号。`${...}` 里只写路径；运算符写在外层。比较前会按 prop 的声明类型做粗粒度
类型检查。`crp-else-if` / `crp-else` 必须紧跟在前一个分支之后。

### 插槽

组件模板可以通过插槽放置 LDC 子节点：

```html
<div class="card">
  <slot></slot>
  <footer><slot name="footer"></slot></footer>
</div>
```

无名称的 `<slot>` 要求组件 `capabilities.container` 为 `true`；具名插槽名必须同时出现在 LDC
节点的 `slots` 校验（组件 capabilities）和 CRP 的 `bindings.slots` 中。

### 安全限制

模板只允许静态 HTML 片段和上述绑定，不能执行脚本：

- 禁止 `script`、`style`、`svg`、`math`、`iframe`、`object`、`embed`、`link`、`meta`、`base` 等可执行或文档级标签；
- 禁止 `on*` 事件属性和 `srcdoc`；
- 静态 `src`/`href`/`action`/`poster`/`srcset` 等资源必须指向 package 内存在的文件；
- 动态 URL 在运行时只允许 `http`、`https`、相对地址和 `#`，`javascript:`、`data:`、协议相对地址和反斜杠会被拒绝；
- CSS 禁止 `@import`、`expression()`、`-moz-binding`、`behavior:` 以及不安全的资源路径。

模板/样式中引用的静态资源路径在 manifest 校验时就会检查存在性；动态 URL 由运行时再检查一次。

## 内置派生 props

Table 的模板可以把 `rows`、`total` 当作 props 使用；它们由可视化运行环境根据 `bind` 的数据源
计算后注入。要在模板中读取这两个字段，manifest 的 `bindings.props` 必须同时列出它们：

```yaml
bindings:
  props: [columns, rows, total, style]
  slots: []
```

## 校验与加载

Node：

```ts
import { loadRenderPackageDirectory } from 'layout-dsl-core/render-package';
```

浏览器：

```ts
import { validateRenderPackageRelations } from 'layout-dsl-core/render-package/browser';
```

`validateLdcProjectFile` 会自动加载内置渲染包；`renderPackageDir` 用于追加 package 目录。
浏览器调用方通过 `renderPackages` 传入 package 源文件。关系校验会检查组件类型/版本、
props 与 slots 声明、默认变体和变体文件是否存在，以及模板安全规则。
