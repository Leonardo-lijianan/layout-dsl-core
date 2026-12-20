# 最新的设计定案

```
adc (core 机制)  →  ldc/checker (判定)  →  ldc/renderer (ViewIR)  →  lde/editor (HTML/CSS/JS)
                                                    ↑ 公开接口
                              第三方编辑器 ──────────┘  只吃 IR

src/ldc/renderer/            ← 层名，留在 -er 家族
  index.ts   render(project, defs): ViewIR
  meta.ts    → WidgetMeta
  node.ts    → ViewNode
  props.ts   → ResolvedProps
  types.ts   ViewIR / ViewNode / WidgetMeta / Binding   ← 数据词表，不押韵

src/lde/editor/
  mount(ir: ViewIR, container)   ← 官方适配器
```
