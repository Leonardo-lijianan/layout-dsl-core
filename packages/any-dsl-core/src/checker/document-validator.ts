import { createIssue, yamlSyntaxIssues } from '../diagnostics/issue.js';
import type { Issue } from '../types/issue.js';
import type { LoadedYamlBundle, LoadResult, ValidationDocument } from '../types/loader.js';
import { createConstraintContext, validateDocumentSemantics } from './constraint-validator.js';
import { validateTypeNode } from './type-node-validator.js';

function validateDocuments(
  documents: ValidationDocument[],
  loaded: LoadResult,
  targetDocuments: ValidationDocument[],
): Issue[] {
  const issues: Issue[] = [...loaded.issues];
  const targetMap = new Map<string, ValidationDocument>();
  for (const document of targetDocuments) {
    targetMap.set(document.specId, document);
  }
  const context = createConstraintContext(loaded.specs, targetMap);

  for (const document of documents) {
    const spec = loaded.specs.get(document.specId);
    if (!spec) {
      issues.push(
        createIssue('spec-not-found', `No loaded spec has id "${document.specId}"`, '/', {
          file: document.filePath,
          bundle: document.bundle,
        }),
      );
      continue;
    }
    if (document.bundle?.doc.errors.length) {
      issues.push(...yamlSyntaxIssues(document.bundle, document.filePath ?? '<input>'));
      continue;
    }
    issues.push(
      ...validateTypeNode(document.value, spec.root, spec, loaded.specs, {
        filePath: document.filePath,
        bundle: document.bundle,
      }),
    );
    issues.push(...validateDocumentSemantics(document, spec, context));
  }
  return issues;
}

function loadedDocument(
  specId: string,
  bundle: LoadedYamlBundle,
  filePath: string,
): ValidationDocument {
  return { specId, value: bundle.value, filePath, bundle };
}

export { loadedDocument, validateDocuments };
