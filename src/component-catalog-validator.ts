import type { Issue, LoadedYamlBundle } from 'any-dsl-core/browser';
import { createIssue } from 'any-dsl-core/browser';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function findDuplicateComponents(bundles: readonly LoadedYamlBundle[], paths: readonly string[]) {
  const seen = new Map<string, string>();
  const issues: Issue[] = [];
  for (const [bundleIndex, bundle] of bundles.entries()) {
    if (!isRecord(bundle.value) || !Array.isArray(bundle.value.componentDefs)) continue;
    for (const [definitionIndex, definition] of bundle.value.componentDefs.entries()) {
      if (!isRecord(definition) || typeof definition.type !== 'string') continue;
      const previousFile = seen.get(definition.type);
      if (previousFile) {
        issues.push(
          createIssue(
            'duplicate-component-type',
            `Component type "${definition.type}" is already declared in ${previousFile}`,
            `/componentDefs/${definitionIndex}/type`,
            {
              file: paths[bundleIndex],
              bundle,
            },
          ),
        );
      } else {
        seen.set(definition.type, paths[bundleIndex] ?? '<component-catalog>');
      }
    }
  }
  return issues;
}

export { findDuplicateComponents };
