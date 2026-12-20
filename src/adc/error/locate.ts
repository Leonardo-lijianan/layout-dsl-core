import { isNode, isMap, isScalar } from 'yaml';
import type { YamlDocument } from '../types/aliases.js';
import { CONTEXT_LINES } from '../constants.js';

function getYamlLine(source: string, offset: number): number {
  if (offset < 0) return 1;
  return source.slice(0, offset).split('\n').length;
}

function getContext(source: string, line: number, context = CONTEXT_LINES): string {
  const lines = source.split('\n');
  const idx = line - 1;
  let out = '';
  for (let i = Math.max(0, idx - context); i <= Math.min(lines.length - 1, idx + context); i++) {
    out += `${i === idx ? '> ' : '  '}${i + 1}: ${lines[i]}\n`;
  }
  return out;
}

// 键类错误指到"键"，其他指到"值"
function locateNode(doc: YamlDocument, segments: string[], keyword: string, params: Record<string, unknown>) {
  if (keyword === 'additionalProperties' && typeof params.additionalProperty === 'string') {
    const parent = doc.getIn(segments.slice(0, -1), true);
    if (isMap(parent)) {
      const hit = parent.items.find(it => isScalar(it.key) && it.key.value === params.additionalProperty);
      if (hit?.key) return hit.key;
    }
  }
  return doc.getIn(segments, true);
}

function lineOf(doc: YamlDocument, source: string, segments: string[], keyword: string, params: Record<string, unknown>): number | '?' {
  const node = locateNode(doc, segments, keyword, params);
  if (isNode(node) && node.range?.[0] != null) return getYamlLine(source, node.range[0]);

  // 展开后的路径可能指向不存在的节点（required 的缺失键、未知的 additionalProperty）
  // 逐级回退到最近的真实祖先，而不是直接掉到文档首节点
  for (let i = segments.length - 1; i > 0; i--) {
    const parent = doc.getIn(segments.slice(0, i), true);
    if (isNode(parent) && parent.range?.[0] != null)
      return getYamlLine(source, parent.range[0]);
  }
  if (isNode(doc.contents) && doc.contents.range?.[0] != null)
    return getYamlLine(source, doc.contents.range[0]);
  return '?';
}

export { getYamlLine, getContext, locateNode, lineOf };
