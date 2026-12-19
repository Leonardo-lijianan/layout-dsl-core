json:*   JSON Schema 原生校验（类型/必填/格式/枚举）
adc:*    引擎 9 个词汇的判定
hook:*   插件通道（core 调度，领域判定）
dsl:*    领域自留地

---

锁定。四前缀 + ADC-01~09，写进契约头，名字不再动。

## 定稿

```
adc.schema.yaml  ── 契约头
错误码命名空间：
  json:*   JSON Schema 原生校验（类型/必填/格式/枚举）  [core 产出]
  adc:*    引擎词汇判定（ADC-01~09）                    [core 产出]
  hook:*   插件通道（core 调度，领域判定）              [信封 core / 内容领域]
  dsl:*    领域自留地（业务规则，core 纯透传）          [领域产出]

core 自有：json:* adc:*
core 提供通道：hook:*
core 透传：dsl:* 及其他一切未知前缀
```

```
ADC-01 $refTargets    引用存在
ADC-02 $refType       类型匹配
ADC-03 $noUnused      未使用（反向引用）
ADC-04 $uniqueKeys    唯一
ADC-05 $namePattern   命名风格（按角色）
ADC-06 $reserved      保留字
ADC-07 $depEdges      依赖方向
ADC-08 $slotAllowed   位置白名单
ADC-09 $refine        粗→细细化
```

## 报错实例

```
json:type            类型不对
json:required        缺字段
json:pattern         格式不符
adc:ref-not-found    引用不存在
adc:unique-dup       重名
hook:no-cycle        环检测（插件）
dsl:primary-required 缺主键（领域）
```

## 三句钉死的边界

1. **封闭的编号，开放的用名** —— ADC-01~09 是封闭集才编号；hook/dsl 开放，用 id/name。
2. **判定通用 → adc 词汇；判定专属 → hook；触发也流程性 → dsl**。
3. **dsl:* 不进 core** —— core 只当管道，不做前缀枚举校验（做了就依赖倒灌）。

---

这套从"要不要为校验改 LDC 结构"一路推到错误码命名空间，闭环了。要不要我现在把 `adc.schema.yaml` 契约头 + 9 个词汇的正式类型定义落出来，配 layout 和 polyforge 两份对照填写示例，跑一遍验证？


---

Ajv作用

1. 静态 $ref 可解 → addSchema（仅 ldc:common）
2. 非 JSON Schema → addKeyword（仅 x-ui）
3. XdcSchema → compile
4. 按兄弟字段动态选 → typeSchemaMap + $refine 派发
