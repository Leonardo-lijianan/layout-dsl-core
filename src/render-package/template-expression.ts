// biome-ignore-all lint/suspicious/noTemplateCurlyInString: CRP syntax is written as literal "${...}" text.

interface ValuePath {
  root: string;
  steps: ValuePathStep[];
}

type ValuePathStep =
  { kind: 'property'; name: string } | { kind: 'index'; key: ValuePath | number };

type TemplatePart = { kind: 'text'; value: string } | { kind: 'path'; path: ValuePath };

type ConditionExpression =
  | { kind: 'literal'; value: string | number | boolean | null }
  | { kind: 'path'; path: ValuePath }
  | { kind: 'not'; operand: ConditionExpression }
  | {
      kind: 'binary';
      operator: '||' | '&&' | '==' | '!=' | '>' | '<' | '>=' | '<=';
      left: ConditionExpression;
      right: ConditionExpression;
    };

type Result<T> = { ok: true; value: T } | { ok: false; error: string };

interface LoopExpression {
  path: ValuePath;
  alias?: string;
}

function isIdentifierStart(character: string | undefined): boolean {
  return character !== undefined && /[A-Za-z_]/.test(character);
}

function isIdentifierPart(character: string | undefined): boolean {
  return character !== undefined && /[A-Za-z0-9_]/.test(character);
}

interface PathState {
  input: string;
  index: number;
}

function skipWhitespace(state: PathState): void {
  while (state.index < state.input.length && /\s/.test(state.input[state.index] ?? '')) {
    state.index += 1;
  }
}

function parseIdentifier(state: PathState): string | undefined {
  if (!isIdentifierStart(state.input[state.index])) return undefined;
  const start = state.index;
  state.index += 1;
  while (isIdentifierPart(state.input[state.index])) state.index += 1;
  return state.input.slice(start, state.index);
}

function parsePathUntil(state: PathState, terminator?: string): Result<ValuePath> {
  const root = parseIdentifier(state);
  if (!root) return { ok: false, error: 'a path must start with an identifier' };
  const steps: ValuePathStep[] = [];
  while (state.index < state.input.length) {
    const character = state.input[state.index];
    if (terminator !== undefined && character === terminator) break;
    if (character === '.') {
      state.index += 1;
      const name = parseIdentifier(state);
      if (!name) return { ok: false, error: 'a property name must follow "."' };
      steps.push({ kind: 'property', name });
      continue;
    }
    if (character === '[') {
      state.index += 1;
      skipWhitespace(state);
      const number = /^\d+/.exec(state.input.slice(state.index))?.[0];
      if (number !== undefined) {
        state.index += number.length;
        skipWhitespace(state);
        if (state.input[state.index] !== ']') {
          return { ok: false, error: 'expected "]" after a numeric index' };
        }
        state.index += 1;
        const value = Number(number);
        if (!Number.isSafeInteger(value)) {
          return { ok: false, error: 'numeric index is too large' };
        }
        steps.push({ kind: 'index', key: value });
        continue;
      }
      const nested = parsePathUntil(state, ']');
      if (!nested.ok) return nested;
      skipWhitespace(state);
      if (state.input[state.index] !== ']') {
        return { ok: false, error: 'expected "]" after an index expression' };
      }
      state.index += 1;
      steps.push({ kind: 'index', key: nested.value });
      continue;
    }
    return { ok: false, error: `unexpected character "${character ?? ''}" in path` };
  }
  if (terminator !== undefined && state.input[state.index] !== terminator) {
    return { ok: false, error: `expected "${terminator}" in path` };
  }
  return { ok: true, value: { root, steps } };
}

function parseValuePath(source: string): Result<ValuePath> {
  const input = source.trim();
  if (!input) return { ok: false, error: 'path is empty' };
  const state: PathState = { input, index: 0 };
  const result = parsePathUntil(state);
  if (!result.ok) return result;
  if (state.index !== input.length) {
    return { ok: false, error: `unexpected character "${input[state.index] ?? ''}" in path` };
  }
  return result;
}

function parseTemplateParts(source: string): Result<TemplatePart[]> {
  const parts: TemplatePart[] = [];
  let text = '';
  const flushText = (): void => {
    if (!text) return;
    parts.push({ kind: 'text', value: text });
    text = '';
  };
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character !== '$') {
      text += character;
      index += 1;
      continue;
    }
    if (source[index + 1] === '$') {
      text += '$';
      index += 2;
      continue;
    }
    if (source[index + 1] !== '{') {
      return { ok: false, error: 'unexpected "$"; use "$$" for a literal dollar sign' };
    }
    const end = source.indexOf('}', index + 2);
    if (end === -1) return { ok: false, error: 'unterminated "${...}" interpolation' };
    flushText();
    const expression = source.slice(index + 2, end);
    const path = parseValuePath(expression);
    if (!path.ok) return { ok: false, error: `invalid path "${expression}": ${path.error}` };
    parts.push({ kind: 'path', path: path.value });
    index = end + 1;
  }
  flushText();
  return { ok: true, value: parts };
}

interface ConditionToken {
  kind: 'path' | 'literal' | 'operator' | 'leftParen' | 'rightParen';
  value?: unknown;
  operator?: string;
  path?: ValuePath;
}

function tokenizeCondition(source: string): Result<ConditionToken[]> {
  const tokens: ConditionToken[] = [];
  let index = 0;
  while (index < source.length) {
    const character = source[index];
    if (character === undefined) break;
    if (/\s/.test(character)) {
      index += 1;
      continue;
    }
    if (character === '$') {
      if (source[index + 1] !== '{') {
        return { ok: false, error: 'unexpected "$" in condition; use "${...}" for a value' };
      }
      const end = source.indexOf('}', index + 2);
      if (end === -1) return { ok: false, error: 'unterminated "${...}" interpolation' };
      const expression = source.slice(index + 2, end);
      const path = parseValuePath(expression);
      if (!path.ok) return { ok: false, error: `invalid path "${expression}": ${path.error}` };
      tokens.push({ kind: 'path', path: path.value });
      index = end + 1;
      continue;
    }
    if (character === '"' || character === "'") {
      const quote = character;
      index += 1;
      let value = '';
      let closed = false;
      while (index < source.length) {
        const current = source[index];
        if (current === quote) {
          index += 1;
          closed = true;
          break;
        }
        if (current === '\\') {
          const escaped = source[index + 1];
          if (escaped === undefined) break;
          const escapes: Record<string, string> = {
            '\\': '\\',
            '"': '"',
            "'": "'",
            n: '\n',
            r: '\r',
            t: '\t',
          };
          value += escapes[escaped] ?? escaped;
          index += 2;
          continue;
        }
        value += current;
        index += 1;
      }
      if (!closed) return { ok: false, error: 'unterminated string literal in condition' };
      tokens.push({ kind: 'literal', value });
      continue;
    }
    if (/[0-9]/.test(character) || (character === '-' && /[0-9]/.test(source[index + 1] ?? ''))) {
      const number = /^-?(?:\d+)(?:\.\d+)?/.exec(source.slice(index))?.[0];
      if (number === undefined) return { ok: false, error: 'invalid number in condition' };
      const value = Number(number);
      if (!Number.isFinite(value)) return { ok: false, error: 'invalid number in condition' };
      tokens.push({ kind: 'literal', value });
      index += number.length;
      continue;
    }
    if (/[A-Za-z_]/.test(character)) {
      const identifier = /^[A-Za-z_][A-Za-z0-9_]*/.exec(source.slice(index))?.[0] ?? '';
      if (identifier === 'true' || identifier === 'false') {
        tokens.push({ kind: 'literal', value: identifier === 'true' });
      } else if (identifier === 'null') {
        tokens.push({ kind: 'literal', value: null });
      } else {
        return {
          ok: false,
          error: `bare identifier "${identifier}" is not allowed; use "\${${identifier}}"`,
        };
      }
      index += identifier.length;
      continue;
    }
    const twoCharacter = source.slice(index, index + 2);
    if (
      twoCharacter === '||' ||
      twoCharacter === '&&' ||
      twoCharacter === '==' ||
      twoCharacter === '!=' ||
      twoCharacter === '>=' ||
      twoCharacter === '<='
    ) {
      tokens.push({ kind: 'operator', operator: twoCharacter });
      index += 2;
      continue;
    }
    if (character === '(' || character === ')') {
      tokens.push({ kind: character === '(' ? 'leftParen' : 'rightParen' });
      index += 1;
      continue;
    }
    if (character === '>' || character === '<' || character === '!') {
      tokens.push({ kind: 'operator', operator: character });
      index += 1;
      continue;
    }
    return { ok: false, error: `unexpected character "${character}" in condition` };
  }
  return { ok: true, value: tokens };
}

interface ConditionParserState {
  tokens: ConditionToken[];
  index: number;
}

function parseConditionOr(state: ConditionParserState): Result<ConditionExpression> {
  let left = parseConditionAnd(state);
  if (!left.ok) return left;
  while (state.tokens[state.index]?.operator === '||') {
    state.index += 1;
    const right = parseConditionAnd(state);
    if (!right.ok) return right;
    left = {
      ok: true,
      value: { kind: 'binary', operator: '||', left: left.value, right: right.value },
    };
  }
  return left;
}

function parseConditionAnd(state: ConditionParserState): Result<ConditionExpression> {
  let left = parseConditionComparison(state);
  if (!left.ok) return left;
  while (state.tokens[state.index]?.operator === '&&') {
    state.index += 1;
    const right = parseConditionComparison(state);
    if (!right.ok) return right;
    left = {
      ok: true,
      value: { kind: 'binary', operator: '&&', left: left.value, right: right.value },
    };
  }
  return left;
}

function parseConditionComparison(state: ConditionParserState): Result<ConditionExpression> {
  let left = parseConditionUnary(state);
  if (!left.ok) return left;
  const operator = state.tokens[state.index]?.operator;
  if (
    operator !== '==' &&
    operator !== '!=' &&
    operator !== '>' &&
    operator !== '<' &&
    operator !== '>=' &&
    operator !== '<='
  ) {
    return left;
  }
  state.index += 1;
  const right = parseConditionUnary(state);
  if (!right.ok) return right;
  left = {
    ok: true,
    value: { kind: 'binary', operator, left: left.value, right: right.value },
  };
  const trailing = state.tokens[state.index]?.operator;
  if (
    trailing === '==' ||
    trailing === '!=' ||
    trailing === '>' ||
    trailing === '<' ||
    trailing === '>=' ||
    trailing === '<='
  ) {
    return { ok: false, error: 'chained comparisons are not supported' };
  }
  return left;
}

function parseConditionUnary(state: ConditionParserState): Result<ConditionExpression> {
  if (state.tokens[state.index]?.operator === '!') {
    state.index += 1;
    const operand = parseConditionUnary(state);
    if (!operand.ok) return operand;
    return { ok: true, value: { kind: 'not', operand: operand.value } };
  }
  return parseConditionPrimary(state);
}

function parseConditionPrimary(state: ConditionParserState): Result<ConditionExpression> {
  const token = state.tokens[state.index];
  if (!token) return { ok: false, error: 'condition is incomplete' };
  if (token.kind === 'path') {
    state.index += 1;
    return { ok: true, value: { kind: 'path', path: token.path as ValuePath } };
  }
  if (token.kind === 'literal') {
    state.index += 1;
    return {
      ok: true,
      value: { kind: 'literal', value: token.value as string | number | boolean | null },
    };
  }
  if (token.kind === 'leftParen') {
    state.index += 1;
    const expression = parseConditionOr(state);
    if (!expression.ok) return expression;
    if (state.tokens[state.index]?.kind !== 'rightParen') {
      return { ok: false, error: 'expected ")" in condition' };
    }
    state.index += 1;
    return expression;
  }
  return { ok: false, error: 'unexpected token in condition' };
}

function parseConditionTemplate(source: string): Result<ConditionExpression> {
  const tokens = tokenizeCondition(source);
  if (!tokens.ok) return tokens;
  if (tokens.value.length === 0) return { ok: false, error: 'condition is empty' };
  const state: ConditionParserState = { tokens: tokens.value, index: 0 };
  const expression = parseConditionOr(state);
  if (!expression.ok) return expression;
  if (state.index !== tokens.value.length) {
    return { ok: false, error: 'unexpected token after condition' };
  }
  return expression;
}

function parseLoopExpression(source: string): Result<LoopExpression> {
  const match = /^\$\{([^}]*)\}(?:\s+as\s+([A-Za-z_][A-Za-z0-9_]*))?\s*$/.exec(source);
  if (!match) return { ok: false, error: 'expected "${...}" or "${...} as alias"' };
  const path = parseValuePath(match[1] ?? '');
  if (!path.ok) return path;
  const alias = match[2];
  if (alias === 'crp' || alias === 'index') {
    return { ok: false, error: `alias "${alias}" is reserved` };
  }
  return {
    ok: true,
    value: alias === undefined ? { path: path.value } : { path: path.value, alias },
  };
}

function isTruthy(value: unknown): boolean {
  if (Array.isArray(value)) return value.length > 0;
  if (value === null || value === undefined) return false;
  if (typeof value === 'string') return value.length > 0;
  if (typeof value === 'number') return value !== 0 && !Number.isNaN(value);
  if (typeof value === 'boolean') return value;
  return true;
}

function resolveValuePath(path: ValuePath, getRoot: (root: string) => unknown): unknown {
  let value = getRoot(path.root);
  for (const step of path.steps) {
    if (value === null || value === undefined) return undefined;
    if (step.kind === 'property') {
      value = (value as Record<string, unknown>)[step.name];
      continue;
    }
    const key = typeof step.key === 'number' ? step.key : resolveValuePath(step.key, getRoot);
    if (key === null || key === undefined) return undefined;
    value = (value as Record<string, unknown>)[String(key)];
  }
  return value;
}

function evaluateConditionExpression(
  expression: ConditionExpression,
  getRoot: (root: string) => unknown,
): unknown {
  if (expression.kind === 'literal') return expression.value;
  if (expression.kind === 'path') return resolveValuePath(expression.path, getRoot);
  if (expression.kind === 'not') {
    return !isTruthy(evaluateConditionExpression(expression.operand, getRoot));
  }
  const left = evaluateConditionExpression(expression.left, getRoot);
  if (expression.operator === '&&') {
    return isTruthy(left) && isTruthy(evaluateConditionExpression(expression.right, getRoot));
  }
  if (expression.operator === '||') {
    return isTruthy(left) || isTruthy(evaluateConditionExpression(expression.right, getRoot));
  }
  const right = evaluateConditionExpression(expression.right, getRoot);
  switch (expression.operator) {
    case '==':
      return left === right;
    case '!=':
      return left !== right;
    case '>':
      return (left as number) > (right as number);
    case '<':
      return (left as number) < (right as number);
    case '>=':
      return (left as number) >= (right as number);
    case '<=':
      return (left as number) <= (right as number);
  }
}

function directCrpProperty(path: ValuePath): string | undefined {
  if (path.root !== 'crp' || path.steps.length !== 1) return undefined;
  const step = path.steps[0];
  return step?.kind === 'property' ? step.name : undefined;
}

function toKebabCase(value: string): string {
  return value.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

function isSafeRuntimeUrl(value: string): boolean {
  const compact = [...value]
    .filter((character) => {
      const code = character.charCodeAt(0);
      return code > 0x20 && code !== 0x7f;
    })
    .join('');
  if (!compact || compact.startsWith('#')) return true;
  if (compact.startsWith('//') || compact.includes('\\')) return false;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(compact)?.[1];
  if (!scheme) return true;
  return scheme.toLowerCase() === 'http' || scheme.toLowerCase() === 'https';
}

export type { ConditionExpression, LoopExpression, TemplatePart, ValuePath, ValuePathStep };
export {
  directCrpProperty,
  evaluateConditionExpression,
  isSafeRuntimeUrl,
  isTruthy,
  parseConditionTemplate,
  parseLoopExpression,
  parseTemplateParts,
  parseValuePath,
  resolveValuePath,
  toKebabCase,
};
