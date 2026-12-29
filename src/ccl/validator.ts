import type { Issue, LoadedYamlBundle } from 'any-dsl-core/browser';
import { createIssue } from 'any-dsl-core/browser';

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function escapePointerSegment(segment: string): string {
  return segment.replaceAll('~', '~0').replaceAll('/', '~1');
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
        seen.set(definition.type, paths[bundleIndex] ?? '<ccl>');
      }
    }
  }
  return issues;
}

function validateOverlayPlacement(
  project: unknown,
  projectFileName: string,
  bundle: LoadedYamlBundle,
  componentDefinitions: readonly unknown[],
): Issue[] {
  const overlayTypes = new Set<string>();
  for (const definition of componentDefinitions) {
    if (
      isRecord(definition) &&
      definition.overlay === true &&
      typeof definition.type === 'string'
    ) {
      overlayTypes.add(definition.type);
    }
  }

  const issues: Issue[] = [];
  function report(code: string, message: string, pointer: string): void {
    issues.push(createIssue(code, message, pointer, { file: projectFileName, bundle }));
  }

  function visitNode(node: unknown, pointer: string, overlayRoot: boolean): void {
    if (!isRecord(node)) return;
    if (typeof node.type === 'string') {
      const isOverlay = overlayTypes.has(node.type);
      if (overlayRoot && !isOverlay) {
        report(
          'overlay-component-required',
          `Overlay root must use a component marked overlay: true; "${node.type}" is not an overlay component`,
          `${pointer}/type`,
        );
      } else if (!overlayRoot && isOverlay) {
        report(
          'overlay-component-placement',
          `Component "${node.type}" is marked overlay: true and can only be used as an entry in overlays`,
          `${pointer}/type`,
        );
      }
    }

    if (Array.isArray(node.children)) {
      for (const [index, child] of node.children.entries()) {
        visitNode(child, `${pointer}/children/${index}`, false);
      }
    }
    if (isRecord(node.slots)) {
      for (const [slotName, slotNodes] of Object.entries(node.slots)) {
        if (!Array.isArray(slotNodes)) continue;
        for (const [index, child] of slotNodes.entries()) {
          visitNode(child, `${pointer}/slots/${escapePointerSegment(slotName)}/${index}`, false);
        }
      }
    }
  }

  if (isRecord(project)) {
    visitNode(project.layout, '/layout', false);
    if (Array.isArray(project.overlays)) {
      for (const [index, overlay] of project.overlays.entries()) {
        visitNode(overlay, `/overlays/${index}`, true);
      }
    }
  }
  return issues;
}

export { findDuplicateComponents, validateOverlayPlacement };
