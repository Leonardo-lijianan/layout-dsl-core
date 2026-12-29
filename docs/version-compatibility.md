# 版本兼容性

本页记录 `layout-dsl-core` 各发布版本与依赖包、LDC/CCL/CRP 契约版本以及内置资源版本的对应关系。

## 0.2.0 依赖图

```text
layout-dsl-studio 0.2.0
├─ layout-dsl-core 0.2.0
│  ├─ LDC / CCL / CRP schema 0.2.0
│  ├─ 内置 CCL 组件：Table / Modal / Drawer 版本 2，其余版本 1
│  ├─ 内置 CRP package 2.0.0
│  └─ any-dsl-core 0.1.1
└─ any-dsl-core 0.1.1
```

## 兼容性矩阵

### layout-dsl-core

| layout-dsl-core | LDC / CCL / CRP schema | 内置 CCL 组件版本 | 内置 CRP package | any-dsl-core |
| --- | --- | --- | --- | --- |
| 0.1.0–0.1.2 | 0.1.0 | 1 | 1.0.0 | 0.1.0 |
| 0.2.0 | 0.2.0 | 1；Table / Modal / Drawer 为 2 | 2.0.0 | 0.1.1 |

### layout-dsl-studio

| layout-dsl-studio | layout-dsl-core | any-dsl-core |
| --- | --- | --- |
| 0.1.0（tag `v0.1.0`） | 0.1.0 | 0.1.0 |
| 0.2.0 | 0.2.0 | 0.1.1 |

## 兼容性规则

- `layout-dsl-core` 对 `any-dsl-core` 使用精确依赖；`layout-dsl-studio` 对两个核心包也使用精确依赖。升级时必须先发布被依赖的包，再发布依赖它的包。
- 同一代 `layout-dsl-core` 中的 LDC、CCL、CRP schema 使用同一个契约版本。0.2.0 起三者都是 `0.2.0`，文档中的 `ldc_version`、`crp_version` 也应写 `0.2.0`。
- 这是 0.x 阶段的版本策略：次版本号（minor）提升表示存在破坏性变更，修订号（patch）只用于兼容修复。达到 1.0 后再按正式语义化版本规则处理。
- 内置 CCL 组件和内置 CRP package 随 `layout-dsl-core` 一起分发，但各自仍有独立版本号；上表记录的是该 `layout-dsl-core` 版本自带的版本组合。
- 当前校验器只检查 `ldc_version`、`crp_version` 等字段的格式，不会在运行时强制要求它们与 schema 版本相等。兼容性由本页的发布约定和包依赖保证；混用不匹配的契约或内置资源不在兼容范围内。

## 0.2.0 的主要变化

- LDC：新增 overlay 组件位置约束，overlay 根节点必须使用带 `overlay: true` 的 CCL 组件。
- CCL：组件定义新增 `overlay` 字段；Table、Modal、Drawer 的定义更新，因此这三个内置组件版本升至 2。Table 还增加了派生的 `rows`、`total` props。
- CRP：模板改用 `${...}` 表达式、`crp-each`、`crp-if` / `crp-else-if` / `crp-else` 和原生 `<slot>`，不再接受旧的 `data-crp-*` 绑定。所有内置 CRP package 因此升至 2.0.0。
- `any-dsl-core`：本次保持 0.1.1，不随布局 DSL 的契约升级而变化。
