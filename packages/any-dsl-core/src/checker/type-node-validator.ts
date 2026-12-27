import { isDeepStrictEqual } from 'node:util';
import { createIssue } from '../diagnostics/issue.js';
import { isRecord } from '../record.js';
import type { AdcSchema, CrossTypeRef, TypeNode } from '../types/generated.js';
import type { Issue } from '../types/issue.js';
import type { LoadedYamlBundle } from '../types/loader.js';

interface StructuralContext {
  specs: ReadonlyMap<string, AdcSchema>;
  filePath?: string | undefined;
  bundle?: LoadedYamlBundle | undefined;
  issues: Issue[];
  referenceStack: Set<string>;
}

function escapePointerSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1');
}

function issue(context: StructuralContext, code: string, message: string, pointer: string): void {
  context.issues.push(
    createIssue(code, message, pointer || '/', { file: context.filePath, bundle: context.bundle }),
  );
}

function validateNode(
  value: unknown,
  node: TypeNode,
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth = 0,
): void {
  if (depth > 512) {
    issue(context, 'type-depth-limit', 'Type validation exceeded the maximum depth', pointer);
    return;
  }

  if (value === null) {
    if (node.notNull !== false) {
      issue(context, 'not-null', 'Value must not be null', pointer);
    }
    return;
  }

  switch (node.type) {
    case 'dynamic':
      return;
    case 'boolean':
      if (typeof value !== 'boolean') {
        issue(context, 'type-mismatch', 'Expected a boolean', pointer);
      }
      return;
    case 'string':
      validateString(value, node, context, pointer);
      return;
    case 'number':
    case 'integer':
      validateNumber(value, node, context, pointer);
      return;
    case 'const':
      if (!isDeepStrictEqual(value, node.const)) {
        issue(context, 'const-mismatch', 'Value does not match the required constant', pointer);
      }
      return;
    case 'enum':
      if (!node.enum.some((candidate) => isDeepStrictEqual(value, candidate))) {
        issue(context, 'enum-mismatch', 'Value is not an allowed enum member', pointer);
      }
      return;
    case 'union':
      validateUnion(value, node.union, spec, pointer, context, depth);
      return;
    case 'ref':
      validateReference(value, node.ref, spec, pointer, context, depth);
      return;
    case 'array':
      validateArray(value, node, spec, pointer, context, depth);
      return;
    case 'map':
      validateMap(value, node, spec, pointer, context, depth);
      return;
    case 'object':
      validateObject(value, node, spec, pointer, context, depth);
      return;
  }
}

function validateString(
  value: unknown,
  node: Extract<TypeNode, { type: 'string' }>,
  context: StructuralContext,
  pointer: string,
): void {
  if (typeof value !== 'string') {
    issue(context, 'type-mismatch', 'Expected a string', pointer);
    return;
  }
  if (node.minLength !== undefined && value.length < node.minLength) {
    issue(
      context,
      'min-length',
      `String must contain at least ${node.minLength} characters`,
      pointer,
    );
  }
  if (node.maxLength !== undefined && value.length > node.maxLength) {
    issue(
      context,
      'max-length',
      `String must contain at most ${node.maxLength} characters`,
      pointer,
    );
  }
  if (node.pattern !== undefined && !matchesPattern(value, node.pattern)) {
    issue(context, 'pattern-mismatch', `String does not match pattern ${node.pattern}`, pointer);
  }
}

function validateNumber(
  value: unknown,
  node: Extract<TypeNode, { type: 'number' | 'integer' }>,
  context: StructuralContext,
  pointer: string,
): void {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    issue(context, 'type-mismatch', `Expected a finite ${node.type}`, pointer);
    return;
  }
  if (node.type === 'integer' && !Number.isInteger(value)) {
    issue(context, 'type-mismatch', 'Expected an integer', pointer);
  }
  if (node.minimum !== undefined && value < node.minimum) {
    issue(context, 'minimum', `Number must be at least ${node.minimum}`, pointer);
  }
  if (node.maximum !== undefined && value > node.maximum) {
    issue(context, 'maximum', `Number must be at most ${node.maximum}`, pointer);
  }
}

function validateArray(
  value: unknown,
  node: Extract<TypeNode, { type: 'array' }>,
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth: number,
): void {
  if (!Array.isArray(value)) {
    issue(context, 'type-mismatch', 'Expected an array', pointer);
    return;
  }
  if (node.minItems !== undefined && value.length < node.minItems) {
    issue(context, 'min-items', `Array must contain at least ${node.minItems} items`, pointer);
  }
  if (node.maxItems !== undefined && value.length > node.maxItems) {
    issue(context, 'max-items', `Array must contain at most ${node.maxItems} items`, pointer);
  }
  if (node.uniqueItems) {
    for (let index = 0; index < value.length; index += 1) {
      const duplicateIndex = value.findIndex(
        (candidate, candidateIndex) =>
          candidateIndex < index && isDeepStrictEqual(candidate, value[index]),
      );
      if (duplicateIndex >= 0) {
        issue(
          context,
          'unique-items',
          `Array item duplicates index ${duplicateIndex}`,
          `${pointer}/${index}`,
        );
      }
    }
  }
  for (const [index, item] of value.entries()) {
    validateNode(item, node.of, spec, `${pointer}/${index}`, context, depth + 1);
  }
}

function validateMap(
  value: unknown,
  node: Extract<TypeNode, { type: 'map' }>,
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth: number,
): void {
  if (!isRecord(value)) {
    issue(context, 'type-mismatch', 'Expected an object map', pointer);
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    const itemPointer = `${pointer}/${escapePointerSegment(key)}`;
    if (node.keyPattern !== undefined && !matchesPattern(key, node.keyPattern)) {
      issue(
        context,
        'key-pattern-mismatch',
        `Map key does not match ${node.keyPattern}`,
        itemPointer,
      );
    }
    validateNode(item, node.of, spec, itemPointer, context, depth + 1);
  }
}

function validateObject(
  value: unknown,
  node: Extract<TypeNode, { type: 'object' }>,
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth: number,
): void {
  if (!isRecord(value)) {
    issue(context, 'type-mismatch', 'Expected an object', pointer);
    return;
  }

  const fields = node.fields ?? {};
  for (const [name, field] of Object.entries(fields)) {
    const fieldPointer = `${pointer}/${escapePointerSegment(name)}`;
    if (!Object.hasOwn(value, name)) {
      if (field.required) {
        issue(context, 'required', `Missing required field "${name}"`, fieldPointer);
      }
      continue;
    }
    validateNode(value[name], field, spec, fieldPointer, context, depth + 1);
  }

  const additionalProperties = node.additionalProperties;
  for (const [name, fieldValue] of Object.entries(value)) {
    if (Object.hasOwn(fields, name)) continue;
    const fieldPointer = `${pointer}/${escapePointerSegment(name)}`;
    if (additionalProperties === false) {
      issue(context, 'additional-property', `Unexpected field "${name}"`, fieldPointer);
    } else if (additionalProperties !== undefined && additionalProperties !== true) {
      validateNode(fieldValue, additionalProperties, spec, fieldPointer, context, depth + 1);
    }
  }
}

function validateUnion(
  value: unknown,
  branches: TypeNode[],
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth: number,
): void {
  for (const branch of branches) {
    const branchIssues: Issue[] = [];
    validateNode(value, branch, spec, pointer, { ...context, issues: branchIssues }, depth + 1);
    if (branchIssues.length === 0) return;
  }
  issue(context, 'union-mismatch', 'Value does not match any union branch', pointer);
}

function validateReference(
  value: unknown,
  reference: string,
  spec: AdcSchema,
  pointer: string,
  context: StructuralContext,
  depth: number,
): void {
  const crossReference = parseCrossTypeRef(reference);
  const targetSpecId = crossReference?.specId ?? spec.id;
  const typeName = crossReference?.typeName ?? reference;
  const targetSpec = context.specs.get(targetSpecId);
  const definition = targetSpec?.types?.[typeName];
  if (!targetSpec || !definition) {
    issue(context, 'unresolved-type-ref', `Type reference "${reference}" was not found`, pointer);
    return;
  }

  const key = `${targetSpecId}#${typeName}@${pointer}`;
  if (context.referenceStack.has(key)) {
    issue(
      context,
      'type-ref-cycle',
      `Type reference cycle detected at "${targetSpecId}#${typeName}"`,
      pointer,
    );
    return;
  }

  context.referenceStack.add(key);
  validateNode(value, definition, targetSpec, pointer, context, depth + 1);
  context.referenceStack.delete(key);
}

function matchesPattern(value: string, pattern: string): boolean {
  try {
    return new RegExp(pattern).test(value);
  } catch {
    return false;
  }
}

function parseCrossTypeRef(value: string): { specId: string; typeName: string } | undefined {
  const separator = value.indexOf('#');
  if (separator < 0) return undefined;
  return {
    specId: value.slice(0, separator),
    typeName: value.slice(separator + 1) as CrossTypeRef,
  };
}

function validateTypeNode(
  value: unknown,
  node: TypeNode,
  spec: AdcSchema,
  specs: ReadonlyMap<string, AdcSchema>,
  options: {
    filePath?: string | undefined;
    bundle?: LoadedYamlBundle | undefined;
  } = {},
): Issue[] {
  const issues: Issue[] = [];
  validateNode(value, node, spec, '', {
    specs,
    ...options,
    issues,
    referenceStack: new Set(),
  });
  return issues;
}

function validateRequiredTypeNames(spec: AdcSchema): Issue[] {
  const issues: Issue[] = [];
  const typeNames = Object.keys(spec.types ?? {});
  const check = (node: TypeNode, pointer: string): void => {
    if (node.type === 'ref' && !node.ref.includes('#') && !typeNames.includes(node.ref)) {
      issues.push(
        createIssue(
          'unresolved-type-ref',
          `Local type reference "${node.ref}" is not declared`,
          `${pointer}/ref`,
        ),
      );
    }
    if (node.type === 'object') {
      for (const [name, field] of Object.entries(node.fields ?? {})) {
        check(field, `${pointer}/fields/${escapePointerSegment(name)}`);
      }
      if (node.additionalProperties && typeof node.additionalProperties === 'object') {
        check(node.additionalProperties, `${pointer}/additionalProperties`);
      }
    } else if (node.type === 'array' || node.type === 'map') {
      check(node.of, `${pointer}/of`);
    } else if (node.type === 'union') {
      for (const [index, branch] of node.union.entries()) {
        check(branch, `${pointer}/union/${index}`);
      }
    }
  };

  check(spec.root, '/root');
  for (const [name, node] of Object.entries(spec.types ?? {})) {
    check(node, `/types/${escapePointerSegment(name)}`);
  }
  return issues;
}

export { validateRequiredTypeNames, validateTypeNode };
