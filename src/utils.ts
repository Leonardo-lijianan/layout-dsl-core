import type { AnySchema, ErrorObject } from 'ajv';
import { type YamlDocument } from './types/yaml.add.js';
import { isNode } from './guards.js';
import { readFile } from 'node:fs/promises';
import { parseDocument } from 'yaml';
import type { LoadedYamlBundle, LoadedAnySchemaBundle, LoadedLdcCompDefsBundle } from './types/yaml.add.js';
import type { LdcComponentDefs } from './types/generated.js';

// 从字符偏移量算行号（返回从1开始的行号）（不依赖库方法，自己算更稳）
function getYamlLine(source: string, offset: number): number {
  if (offset < 0) return 1;
  return source.slice(0, offset).split('\n').length;
}

// 获取错误行前后各 context 行的上下文
function getContext(source: string, line: number, context = 2): string {
  const lines = source.split('\n');
  const idx = line - 1; // 转成0-based索引
  const start = Math.max(0, idx - context);
  const end = Math.min(lines.length - 1, idx + context);
  let result = '';
  for (let i = start; i <= end; i++) {
    const marker = i === idx ? '> ' : '  ';
    result += `${marker}${i + 1}: ${lines[i]}\n`;
  }
  return result;
}

// 沿路径找节点（复用）
function getNodeAtPath(node: unknown, segments: string[]): unknown {
  let current: unknown = node;
  for (const key of segments) {
    if (isNode(current)) {
      current = current.get?.(key) ?? (current as Record<string, unknown>)[key];
    } else {
      return undefined;
    }
  }
  return current;
}

function formatAjvError(err: ErrorObject): string {
  let msg = `x ${err.message}`;
  const p = err.params as Record<string, unknown>;

  switch (err.keyword) {
    case 'additionalProperties':
      msg += ` → 多余属性: "${p.additionalProperty}"`;
      break;
    case 'required':
      msg += ` → 缺失属性: "${p.missingProperty}"`;
      break;
    case 'type':
      msg += ` → 期望类型: ${JSON.stringify(p.type)}`;
      break;
    case 'enum':
      msg += ` → 允许值: ${JSON.stringify(p.allowedValues)}`;
      break;
    case 'minimum':
    case 'maximum':
    case 'exclusiveMinimum':
    case 'exclusiveMaximum':
      msg += ` → 需满足: ${p.comparison} ${p.limit}`;
      break;
    case 'minLength':
    case 'maxLength':
      msg += ` → 长度限制: ${p.limit}`;
      break;
    case 'pattern':
      msg += ` → 需匹配正则: ${p.pattern}`;
      break;
    case 'format':
      msg += ` → 期望格式: ${p.format}`;
      break;
    case 'minItems':
    case 'maxItems':
      msg += ` → 数组长度限制: ${p.limit}`;
      break;
    case 'uniqueItems':
      msg += ` → 重复项位置: 第${p.i}个 和 第${p.j}个`;
      break;
    case 'minProperties':
    case 'maxProperties':
      msg += ` → 属性数量限制: ${p.limit}`;
      break;
    case 'const':
      msg += ` → 期望值: ${JSON.stringify(p.allowedValue)}`;
      break;
    case 'multipleOf':
      msg += ` → 必须是 ${p.multipleOf} 的倍数`;
      break;
    default:
      if (Object.keys(p).length > 0) {
        msg += ` → ${JSON.stringify(p)}`;
      }
  }

  return msg;
}

function getYamlValidateErrorDetail(
  errors: ErrorObject[] | null | undefined,
  dataDoc: YamlDocument,
  dataSource: string
): string {
  if (!errors) return '';
  let errorDetails = '';

  for (const err of errors) {
    // 构建更具体的路径（指向具体出错的属性）
    let specificPath = err.instancePath;
    if (err.keyword === 'additionalProperties' && err.params.additionalProperty) {
      specificPath = `${err.instancePath}/${err.params.additionalProperty}`;
    } else if (err.keyword === 'required' && err.params.missingProperty) {
      specificPath = `${err.instancePath}/${err.params.missingProperty}`;
    }

    const specificSegments = specificPath.split('/').filter(Boolean);
    const originalSegments = err.instancePath.split('/').filter(Boolean);

    // 用 dataDoc.getIn() 替代手动遍历，正确处理数组索引
    let foundNode: unknown = dataDoc.getIn(specificSegments, true);
    if (foundNode === undefined) {
      foundNode = dataDoc.getIn(originalSegments, true);
    }

    // 取行号（getYamlLine 已返回从1开始的行号，不再 +1）
    let line: number | '?' = '?';
    if (isNode(foundNode) && foundNode.range?.[0] != null) {
      line = getYamlLine(dataSource, foundNode.range[0]);
    } else if (isNode(dataDoc.contents) && dataDoc.contents.range?.[0] != null) {
      line = getYamlLine(dataSource, dataDoc.contents.range[0]);
    }

    const context = typeof line === 'number' ? getContext(dataSource, line, 2) : '';

    // 组装（调用独立函数）
    let msg = formatAjvError(err);
    msg += `\n  路径: ${specificPath || '根'}\n  行号: 第${line}行`;
    if (context) msg += `\n  上下文:\n${context}`;

    errorDetails += msg + '\n\n';
  }
  return errorDetails.trimEnd();
}

async function loadYamlFile<T>(filePath: string): Promise<LoadedYamlBundle<T>> {
  const source = await readFile(filePath, 'utf8');
  const doc = parseDocument(source);
  const value = doc.toJS() as T;
  return { source, doc, value };
}

async function loadAnySchemaFile(filePath: string): Promise<LoadedAnySchemaBundle> {
  return loadYamlFile<AnySchema>(filePath);
}

async function loadLdcCompsDefFile(filePath: string): Promise<LoadedLdcCompDefsBundle> {
  return loadYamlFile<LdcComponentDefs>(filePath);
}

export { getYamlLine, getYamlValidateErrorDetail, loadYamlFile, loadAnySchemaFile, loadLdcCompsDefFile };
