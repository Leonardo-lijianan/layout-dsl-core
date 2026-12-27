import { isDeepStrictEqual } from 'node:util';
import { createIssue } from '../diagnostics/issue.js';
import { isRecord } from '../record.js';
import type {
  AdcSchema,
  Constraint,
  ConstraintConditional,
  ConstraintGate,
  ConstraintInlineRef,
  ConstraintPolymorphic,
  ConstraintStateMachine,
  ConstraintUnique,
  ConstraintUnused,
  FieldName,
  Target,
  TypeNode,
  When,
} from '../types/generated.js';
import type { Issue } from '../types/issue.js';
import type { ValidationDocument } from '../types/loader.js';
import { validateTypeNode } from './type-node-validator.js';

interface PathMatch {
  value: unknown;
  parent: unknown;
  pointer: string;
}

interface TargetMatch {
  key: string;
  value: unknown;
  specId: string;
}

interface ConstraintContext {
  specs: ReadonlyMap<string, AdcSchema>;
  documents: ReadonlyMap<string, ValidationDocument>;
  globalUnique: Map<string, unknown[]>;
}

function escapeSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1');
}

function unescapeSegment(segment: string): string {
  return segment.replaceAll('~1', '/').replaceAll('~0', '~');
}

function childEntries(value: unknown): Array<[string, unknown]> {
  if (Array.isArray(value)) return value.map((item, index) => [String(index), item]);
  return isRecord(value) ? Object.entries(value) : [];
}

function patternTokens(pattern: string): string[] {
  return pattern
    .split('/')
    .filter(Boolean)
    .map((token) => (token === '*' || token === '**' ? token : unescapeSegment(token)));
}

function collectMatches(value: unknown, pattern: string): PathMatch[] {
  const tokens = patternTokens(pattern);
  const matches: PathMatch[] = [];
  const seen = new Set<string>();

  const visit = (
    current: unknown,
    parent: unknown,
    tokenIndex: number,
    segments: string[],
  ): void => {
    if (tokenIndex === tokens.length) {
      const pointer = `/${segments.map(escapeSegment).join('/')}`;
      if (!seen.has(pointer)) {
        matches.push({ value: current, parent, pointer });
        seen.add(pointer);
      }
      return;
    }

    const token = tokens[tokenIndex];
    if (token === undefined) return;
    if (token === '**') {
      visit(current, parent, tokenIndex + 1, segments);
      for (const [key, child] of childEntries(current)) {
        visit(child, current, tokenIndex, [...segments, key]);
      }
      return;
    }

    if (token === '*') {
      for (const [key, child] of childEntries(current)) {
        visit(child, current, tokenIndex + 1, [...segments, key]);
      }
      return;
    }

    if (Array.isArray(current) && /^\d+$/.test(token)) {
      const index = Number(token);
      if (index < current.length) {
        visit(current[index], current, tokenIndex + 1, [...segments, token]);
      }
    } else if (isRecord(current) && Object.hasOwn(current, token)) {
      visit(current[token], current, tokenIndex + 1, [...segments, token]);
    }
  };

  visit(value, undefined, 0, []);
  return matches;
}

function collectRelative(value: unknown, path: string): unknown[] {
  const tokens = patternTokens(path);
  const result: unknown[] = [];
  const visit = (current: unknown, tokenIndex: number): void => {
    if (tokenIndex === tokens.length) {
      result.push(current);
      return;
    }
    const token = tokens[tokenIndex];
    if (token === undefined) return;
    if (token === '**') {
      visit(current, tokenIndex + 1);
      for (const [, child] of childEntries(current)) visit(child, tokenIndex);
      return;
    }
    if (token === '*') {
      for (const [, child] of childEntries(current)) visit(child, tokenIndex + 1);
      return;
    }
    if (Array.isArray(current) && /^\d+$/.test(token)) {
      const index = Number(token);
      if (index < current.length) visit(current[index], tokenIndex + 1);
    } else if (isRecord(current) && Object.hasOwn(current, token)) {
      visit(current[token], tokenIndex + 1);
    }
  };
  visit(value, 0);
  return result;
}

function resolvePointer(value: unknown, pointer: string): unknown {
  let current = value;
  for (const segment of patternTokens(pointer)) {
    if (Array.isArray(current) && /^\d+$/.test(segment)) {
      current = current[Number(segment)];
    } else if (isRecord(current)) {
      current = current[segment];
    } else {
      return undefined;
    }
  }
  return current;
}

function resolveTarget(
  name: string,
  spec: AdcSchema,
  context: ConstraintContext,
  stack = new Set<string>(),
): Map<string, TargetMatch> {
  const stackKey = `${spec.id}#${name}`;
  if (stack.has(stackKey)) return new Map();
  stack.add(stackKey);

  const definition = spec.targets?.[name];
  if (!definition) return new Map();
  const result = new Map<string, TargetMatch>();
  const sources = Array.isArray(definition.source) ? definition.source : [definition.source];
  for (const source of sources) {
    if (typeof source === 'string' && source.includes('#')) {
      const separator = source.indexOf('#');
      const targetSpecId = source.slice(0, separator);
      const targetName = source.slice(separator + 1);
      const targetSpec = context.specs.get(targetSpecId);
      if (!targetSpec) continue;
      for (const [key, entry] of resolveTarget(targetName, targetSpec, context, stack)) {
        result.set(key, entry);
      }
      continue;
    }

    const document = context.documents.get(spec.id);
    if (!document) continue;
    const sourceValue = resolvePointer(document.value, source);
    collectTargetValues(sourceValue, definition, spec.id, result);
  }

  stack.delete(stackKey);
  return result;
}

function collectTargetValues(
  source: unknown,
  definition: Target,
  specId: string,
  output: Map<string, TargetMatch>,
): void {
  if (definition.selector === 'key') {
    if (isRecord(source)) {
      for (const [key, value] of Object.entries(source)) {
        output.set(key, { key, value, specId });
      }
    }
    return;
  }

  const values = Array.isArray(source) ? source : isRecord(source) ? Object.values(source) : [];
  for (const value of values) {
    if (!isRecord(value)) continue;
    const key = value[definition.field];
    if (typeof key === 'string') output.set(key, { key, value, specId });
  }
}

function isWhenSatisfied(value: unknown, when: When | ConstraintConditional['when']): boolean {
  if (!isRecord(value)) return false;
  if ('field' in when) {
    const field = when.field;
    if ('equals' in when) return isDeepStrictEqual(value[field], when.equals);
    if ('in' in when)
      return when.in.some((candidate) => isDeepStrictEqual(value[field], candidate));
    return Object.hasOwn(value, field) === when.exists;
  }

  const matches = collectMatches(value, when.path);
  return matches.some((match) => {
    if ('equals' in when) return isDeepStrictEqual(match.value, when.equals);
    if ('in' in when) return when.in.some((candidate) => isDeepStrictEqual(match.value, candidate));
    return (match.value !== undefined) === when.exists;
  });
}

function addIssue(
  issues: Issue[],
  document: ValidationDocument,
  code: string,
  message: string,
  pointer: string,
  severity: Issue['severity'] = 'error',
): void {
  issues.push(
    createIssue(
      code,
      message,
      pointer,
      { file: document.filePath, bundle: document.bundle },
      severity,
    ),
  );
}

function validateReferences(
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
): Issue[] {
  const issues: Issue[] = [];
  for (const reference of spec.refs ?? []) {
    const target = resolveTarget(reference.target, spec, context);
    const matches = collectMatches(document.value, reference.path);
    if (reference.required && matches.length === 0) {
      addIssue(
        issues,
        document,
        'reference-required',
        'Required reference path did not match any value',
        reference.path,
      );
      continue;
    }
    for (const match of matches) {
      if (reference.when && !isWhenSatisfied(match.parent, reference.when)) continue;
      const values =
        reference.valueKind === 'stringArray'
          ? Array.isArray(match.value)
            ? match.value
            : null
          : [match.value];
      if (values === null) {
        addIssue(
          issues,
          document,
          'reference-type',
          'Expected an array of reference strings',
          match.pointer,
        );
        continue;
      }
      if (reference.required && values.length === 1 && values[0] === undefined) {
        addIssue(
          issues,
          document,
          'reference-required',
          'Reference value is required',
          match.pointer,
        );
        continue;
      }
      if (reference.required && values.length === 0) {
        addIssue(
          issues,
          document,
          'reference-required',
          'At least one reference value is required',
          match.pointer,
        );
        continue;
      }
      for (const item of values) {
        if (typeof item !== 'string') {
          addIssue(
            issues,
            document,
            'reference-type',
            'Expected a string reference',
            match.pointer,
          );
          continue;
        }
        if (reference.required && item.length === 0) {
          addIssue(
            issues,
            document,
            'reference-required',
            'Reference value must not be empty',
            match.pointer,
          );
          continue;
        }
        if (!target.has(item)) {
          addIssue(
            issues,
            document,
            'reference-not-found',
            `Reference "${item}" was not found`,
            match.pointer,
          );
        }
      }
    }
  }
  return issues;
}

function validateConstraints(
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
): Issue[] {
  const issues: Issue[] = [];
  const documentUnique = new Map<string, unknown[]>();

  const check = (constraint: Constraint, depth = 0, ruleKey = ''): void => {
    if (depth > 64) {
      addIssue(
        issues,
        document,
        'constraint-depth-limit',
        'Constraint nesting is too deep',
        '/constraints',
      );
      return;
    }
    switch (constraint.kind) {
      case 'unique':
        validateUnique(
          constraint,
          document,
          context,
          documentUnique,
          issues,
          `${spec.id}:${ruleKey}:${constraint.path}`,
        );
        break;
      case 'polymorphic':
        validatePolymorphic(constraint, document, spec, context, issues);
        break;
      case 'gate':
        validateGate(constraint, document, spec, context, issues);
        break;
      case 'inlineRef':
        validateInlineRef(constraint, document, spec, context, issues);
        break;
      case 'stateMachine':
        validateStateMachine(constraint, document, issues);
        break;
      case 'conditional':
        if (isWhenSatisfied(document.value, constraint.when)) {
          for (const [childIndex, child] of constraint.then.entries()) {
            check(child, depth + 1, `${ruleKey}.${childIndex}`);
          }
        }
        break;
      case 'unused':
        validateUnused(constraint, document, spec, issues);
        break;
    }
  };

  for (const [index, constraint] of (spec.constraints ?? []).entries()) {
    check(constraint, 0, String(index));
  }
  return issues;
}

function validateUnique(
  constraint: ConstraintUnique,
  document: ValidationDocument,
  context: ConstraintContext,
  documentUnique: Map<string, unknown[]>,
  issues: Issue[],
  uniqueKey: string,
): void {
  const seen = constraint.scope === 'global' ? context.globalUnique : documentUnique;
  const values = seen.get(uniqueKey) ?? [];
  for (const match of collectMatches(document.value, constraint.path)) {
    if (values.some((value) => isDeepStrictEqual(value, match.value))) {
      addIssue(
        issues,
        document,
        'not-unique',
        `Duplicate value at ${match.pointer}`,
        match.pointer,
      );
    } else {
      values.push(match.value);
    }
  }
  seen.set(uniqueKey, values);
}

function validatePolymorphic(
  constraint: ConstraintPolymorphic,
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
  issues: Issue[],
): void {
  const componentTable = resolveTarget(constraint.table.target, spec, context);
  for (const match of collectMatches(document.value, constraint.target)) {
    if (!isRecord(match.value) || !isRecord(match.parent)) continue;
    const discriminator = match.parent[constraint.by];
    if (typeof discriminator !== 'string') {
      addIssue(
        issues,
        document,
        'polymorphic-discriminator',
        `Missing discriminator "${constraint.by}"`,
        match.pointer,
      );
      continue;
    }
    const component = componentTable.get(discriminator);
    if (!component || !isRecord(component.value)) {
      addIssue(
        issues,
        document,
        'component-not-found',
        `Unknown component "${discriminator}"`,
        match.pointer,
      );
      continue;
    }

    const typeNodes = collectRelative(component.value, constraint.table.propsType);
    if (typeNodes.length !== 1 || !isTypeNode(typeNodes[0])) {
      addIssue(
        issues,
        document,
        'component-props-type',
        `Component "${discriminator}" must define one propsType`,
        match.pointer,
      );
      continue;
    }

    let props = match.value;
    if (constraint.mergeDefaults && constraint.table.defaults) {
      const defaults = collectRelative(component.value, constraint.table.defaults)[0];
      if (defaults !== undefined && !isRecord(defaults)) {
        addIssue(
          issues,
          document,
          'component-defaults',
          `Component "${discriminator}" has invalid defaults`,
          match.pointer,
        );
        continue;
      }
      props = { ...(isRecord(defaults) ? defaults : {}), ...match.value };
    }

    const typeSpec = context.specs.get(component.specId);
    if (!typeSpec) {
      addIssue(
        issues,
        document,
        'component-spec-not-found',
        `Spec "${component.specId}" was not loaded`,
        match.pointer,
      );
      continue;
    }
    issues.push(
      ...validateTypeNode(props, typeNodes[0], typeSpec, context.specs, {
        filePath: document.filePath,
        bundle: document.bundle,
      }),
    );
  }
}

function validateGate(
  constraint: ConstraintGate,
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
  issues: Issue[],
): void {
  const table = resolveTarget(constraint.source, spec, context);
  for (const match of collectMatches(document.value, constraint.target)) {
    const discriminator = isRecord(match.parent) ? match.parent[constraint.by] : undefined;
    const selected = typeof discriminator === 'string' ? table.get(discriminator) : undefined;
    if (!selected || !isRecord(selected.value)) {
      addIssue(
        issues,
        document,
        'gate-target-not-found',
        `No target entry for "${String(discriminator)}"`,
        match.pointer,
      );
      continue;
    }
    const capability = resolveFieldPath(selected.value, constraint.field);
    if (!checkGatePolicy(constraint, match.value, capability)) {
      addIssue(
        issues,
        document,
        'gate-rejected',
        `Value is not allowed by "${constraint.field}"`,
        match.pointer,
      );
    }
  }
}

function checkGatePolicy(constraint: ConstraintGate, value: unknown, capability: unknown): boolean {
  switch (constraint.policy) {
    case 'allowWhenTrue':
      return capability === true;
    case 'forbidWhenTrue':
      return capability !== true;
    case 'keysSubset':
      return (
        isRecord(value) &&
        Array.isArray(capability) &&
        Object.keys(value).every((key) => capability.includes(key))
      );
    case 'allowWhenContains':
      return Array.isArray(capability) && capability.includes(value);
  }
}

function validateInlineRef(
  constraint: ConstraintInlineRef,
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
  issues: Issue[],
): void {
  for (const match of collectMatches(document.value, constraint.target)) {
    if (typeof match.value !== 'string') {
      addIssue(
        issues,
        document,
        'inline-ref-type',
        'Expected an inline reference string',
        match.pointer,
      );
      continue;
    }
    const values = match.value.split(constraint.split);
    const resolvedParts = new Map<number, TargetMatch>();
    for (const part of constraint.parts) {
      const value = values[part.index];
      if (value === undefined) {
        addIssue(
          issues,
          document,
          'inline-ref-part-missing',
          `Missing inline reference part ${part.index}`,
          match.pointer,
        );
        continue;
      }
      if (part.relative) {
        const previousIndex = Number(part.relative.slice('part'.length));
        const previous = resolvedParts.get(previousIndex);
        const selectedField =
          previous && isRecord(previous.value) && part.field
            ? previous.value[part.field]
            : undefined;
        const exists = Array.isArray(selectedField)
          ? selectedField.includes(value)
          : selectedField === value;
        if (!exists) {
          addIssue(
            issues,
            document,
            'inline-ref-not-found',
            `Inline value "${value}" was not found`,
            match.pointer,
          );
        }
        continue;
      }
      const target = resolveTarget(part.target, spec, context);
      const selected = target.get(value);
      if (!selected) {
        addIssue(
          issues,
          document,
          'inline-ref-not-found',
          `Inline value "${value}" was not found`,
          match.pointer,
        );
      } else {
        resolvedParts.set(part.index, selected);
      }
    }
  }
}

function validateStateMachine(
  constraint: ConstraintStateMachine,
  document: ValidationDocument,
  issues: Issue[],
): void {
  for (const match of collectMatches(document.value, constraint.target)) {
    if (!isRecord(match.value)) continue;
    const allowed = collectRelative(match.value, constraint.values);
    const state = collectRelative(match.value, constraint.state)[0];
    const initial = collectRelative(match.value, constraint.initial)[0];
    const transitions = collectRelative(match.value, constraint.from).concat(
      collectRelative(match.value, constraint.to),
    );
    for (const value of [state, initial, ...transitions]) {
      if (
        value !== undefined &&
        !allowed.some((candidate) => isDeepStrictEqual(candidate, value))
      ) {
        addIssue(
          issues,
          document,
          'state-not-found',
          `State "${String(value)}" is not declared`,
          match.pointer,
        );
      }
    }
  }
}

function validateUnused(
  constraint: ConstraintUnused,
  document: ValidationDocument,
  spec: AdcSchema,
  issues: Issue[],
): void {
  const used = new Set<string>();
  for (const targetName of constraint.refs) {
    for (const reference of spec.refs ?? []) {
      if (reference.target !== targetName) continue;
      for (const match of collectMatches(document.value, reference.path)) {
        if (typeof match.value === 'string') used.add(match.value);
        else if (Array.isArray(match.value)) {
          for (const value of match.value) if (typeof value === 'string') used.add(value);
        }
      }
    }
  }
  for (const match of collectMatches(document.value, constraint.path)) {
    if (typeof match.value === 'string' && !used.has(match.value)) {
      addIssue(
        issues,
        document,
        'unused-target',
        `Value "${match.value}" is not referenced`,
        match.pointer,
        'warning',
      );
    }
  }
}

function resolveFieldPath(value: unknown, fieldPath: string): unknown {
  let current = value;
  for (const field of fieldPath.split('.')) {
    if (!isRecord(current)) return undefined;
    current = current[field as FieldName];
  }
  return current;
}

function isTypeNode(value: unknown): value is TypeNode {
  return isRecord(value) && typeof value.type === 'string';
}

function validateDocumentSemantics(
  document: ValidationDocument,
  spec: AdcSchema,
  context: ConstraintContext,
): Issue[] {
  return [
    ...validateReferences(document, spec, context),
    ...validateConstraints(document, spec, context),
  ];
}

function createConstraintContext(
  specs: ReadonlyMap<string, AdcSchema>,
  documents: ReadonlyMap<string, ValidationDocument>,
  globalUnique = new Map<string, unknown[]>(),
): ConstraintContext {
  return { specs, documents, globalUnique };
}

export { collectMatches, createConstraintContext, resolveTarget, validateDocumentSemantics };
