interface YamlNode {
  range?: [number, number];
  get?: (key: string) => unknown;
}

// 类型守卫：判断是不是 YAML 节点
function isNode(v: unknown): v is YamlNode {
  return typeof v === 'object' && v !== null;
}

export { isNode };
