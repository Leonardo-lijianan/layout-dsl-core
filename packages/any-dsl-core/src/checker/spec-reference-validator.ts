import { createIssue } from '../diagnostics/issue.js';
import type { AdcSchema, Constraint, TypeNode } from '../types/generated.js';
import type { Issue } from '../types/issue.js';

function validateSpecReferences(
  specs: ReadonlyMap<string, AdcSchema>,
  files: ReadonlyMap<string, string>,
): Issue[] {
  const issues: Issue[] = [];

  for (const spec of specs.values()) {
    const file = files.get(spec.id);
    const add = (code: string, message: string, pointer: string): void => {
      issues.push(createIssue(code, message, pointer, { file }));
    };
    const imports = new Set(spec.imports ?? []);
    const checkType = (node: TypeNode, pointer: string): void => {
      if (node.type === 'ref') {
        const reference = node.ref;
        const separator = reference.indexOf('#');
        if (separator < 0) {
          if (!spec.types?.[reference]) {
            add(
              'unresolved-type-ref',
              `Local type "${reference}" is not declared`,
              `${pointer}/ref`,
            );
          }
        } else {
          const targetSpecId = reference.slice(0, separator);
          const targetName = reference.slice(separator + 1);
          if (!imports.has(targetSpecId)) {
            add(
              'missing-import',
              `Type reference requires import "${targetSpecId}"`,
              `${pointer}/ref`,
            );
          } else if (!specs.get(targetSpecId)?.types?.[targetName]) {
            add('unresolved-type-ref', `Type "${reference}" was not found`, `${pointer}/ref`);
          }
        }
      }

      if (node.type === 'string' && node.pattern !== undefined) {
        checkPattern(node.pattern, `${pointer}/pattern`, add);
      } else if (node.type === 'map' && node.keyPattern !== undefined) {
        checkPattern(node.keyPattern, `${pointer}/keyPattern`, add);
      }

      if (node.type === 'object') {
        for (const [name, field] of Object.entries(node.fields ?? {})) {
          checkType(field, `${pointer}/fields/${escapePointerSegment(name)}`);
        }
        if (node.additionalProperties && typeof node.additionalProperties === 'object') {
          checkType(node.additionalProperties, `${pointer}/additionalProperties`);
        }
      } else if (node.type === 'array' || node.type === 'map') {
        checkType(node.of, `${pointer}/of`);
      } else if (node.type === 'union') {
        for (const [index, branch] of node.union.entries()) {
          checkType(branch, `${pointer}/union/${index}`);
        }
      }
    };

    checkType(spec.root, '/root');
    for (const [name, node] of Object.entries(spec.types ?? {})) {
      checkType(node, `/types/${escapePointerSegment(name)}`);
    }

    for (const [name, target] of Object.entries(spec.targets ?? {})) {
      const sources = Array.isArray(target.source) ? target.source : [target.source];
      for (const source of sources) {
        if (typeof source !== 'string' || !source.includes('#')) continue;
        const separator = source.indexOf('#');
        const targetSpecId = source.slice(0, separator);
        const targetName = source.slice(separator + 1);
        if (!imports.has(targetSpecId)) {
          add(
            'missing-import',
            `Target reference requires import "${targetSpecId}"`,
            `/targets/${name}/source`,
          );
        } else if (!specs.get(targetSpecId)?.targets?.[targetName]) {
          add(
            'unresolved-target-ref',
            `Target "${source}" was not found`,
            `/targets/${name}/source`,
          );
        }
      }
    }

    for (const [index, reference] of (spec.refs ?? []).entries()) {
      if (!spec.targets?.[reference.target]) {
        add(
          'unresolved-target-ref',
          `Reference target "${reference.target}" is not declared`,
          `/refs/${index}/target`,
        );
      }
    }

    for (const [index, constraint] of (spec.constraints ?? []).entries()) {
      checkConstraint(constraint, `/constraints/${index}`, spec, add);
    }
  }

  return issues;
}

function checkConstraint(
  constraint: Constraint,
  pointer: string,
  spec: AdcSchema,
  add: (code: string, message: string, pointer: string) => void,
): void {
  const checkTarget = (name: string, at: string): void => {
    if (!spec.targets?.[name]) add('unresolved-target-ref', `Target "${name}" is not declared`, at);
  };
  switch (constraint.kind) {
    case 'polymorphic':
      checkTarget(constraint.table.target, `${pointer}/table/target`);
      break;
    case 'gate':
      checkTarget(constraint.source, `${pointer}/source`);
      break;
    case 'inlineRef':
      for (const [index, part] of constraint.parts.entries()) {
        checkTarget(part.target, `${pointer}/parts/${index}/target`);
      }
      break;
    case 'unused':
      for (const [index, name] of constraint.refs.entries()) {
        checkTarget(name, `${pointer}/refs/${index}`);
      }
      break;
    case 'conditional':
      for (const [index, nested] of constraint.then.entries()) {
        checkConstraint(nested, `${pointer}/then/${index}`, spec, add);
      }
      break;
  }
}

function checkPattern(
  pattern: string,
  pointer: string,
  add: (code: string, message: string, pointer: string) => void,
): void {
  try {
    new RegExp(pattern);
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    add('invalid-pattern', `Invalid regular expression: ${reason}`, pointer);
  }
}

function escapePointerSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1');
}

export { validateSpecReferences };
