import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseDocument, stringify } from 'yaml';

const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const schemaPath = resolve(projectRoot, 'assets/adc/schemas/adc.schema.yaml');
const outputPath = resolve(projectRoot, 'assets/adc/schemas/core.adc.yaml');

const schemaDoc = parseDocument(await readFile(schemaPath, 'utf8'));
if (schemaDoc.errors.length > 0) {
  throw new Error(`Failed to parse ${schemaPath}: ${schemaDoc.errors[0].message}`);
}

const jsonSchema = schemaDoc.toJS();
const definitions = jsonSchema.$defs;
if (!definitions || typeof definitions !== 'object') {
  throw new Error('adc.schema.yaml must define $defs');
}

const refName = (ref) => {
  const match = /^#\/\$defs\/([A-Za-z_][A-Za-z0-9_]*)$/.exec(ref);
  if (!match || !Object.hasOwn(definitions, match[1])) {
    throw new Error(`Unsupported or unresolved $ref: ${ref}`);
  }
  return match[1];
};

const stats = { oneOf: 0, anyOf: 0 };

function resolveDefinition(ref) {
  const name = refName(ref);
  return definitions[name];
}

function mergePropertySchema(left, right, _path) {
  if (left === false || right === false) return false;
  if (left === true) return right;
  if (right === true) return left;
  if (JSON.stringify(left) === JSON.stringify(right)) return left;
  if (right && typeof right === 'object' && Object.hasOwn(right, 'const')) return right;
  if (left && typeof left === 'object' && Object.hasOwn(left, 'const')) return left;
  return { allOf: [left, right] };
}

function mergeSchemas(left, right, path) {
  if (left === false || right === false) return false;
  if (left === true) return right;
  if (right === true) return left;
  const merged = { ...left, ...right };

  if (left.properties || right.properties) {
    const properties = { ...(left.properties ?? {}) };
    for (const [name, value] of Object.entries(right.properties ?? {})) {
      properties[name] = Object.hasOwn(properties, name)
        ? mergePropertySchema(properties[name], value, `${path}/properties/${name}`)
        : value;
    }
    merged.properties = properties;
  }

  if (left.required || right.required) {
    merged.required = [...new Set([...(left.required ?? []), ...(right.required ?? [])])];
  }

  if (Object.hasOwn(left, 'additionalProperties') || Object.hasOwn(right, 'additionalProperties')) {
    const a = left.additionalProperties;
    const b = right.additionalProperties;
    if (a === false || b === false) merged.additionalProperties = false;
    else if (a === undefined || a === true) merged.additionalProperties = b;
    else if (b === undefined || b === true) merged.additionalProperties = a;
    else merged.additionalProperties = { allOf: [a, b] };
  }

  if (Object.hasOwn(left, 'type') && Object.hasOwn(right, 'type') && left.type !== right.type) {
    if (!(right.type && typeof right.type === 'object' && Object.hasOwn(right.type, 'const'))) {
      throw new Error(`Cannot intersect different JSON Schema types at ${path}`);
    }
  }

  return merged;
}

function makeRequiredKeyAlternativesExclusive(branches, base) {
  if (base.additionalProperties !== false || !base.properties) return branches;
  const keys = branches.map((branch) =>
    Array.isArray(branch.required) && branch.required.length === 1 ? branch.required[0] : null,
  );
  if (keys.some((key) => key === null) || new Set(keys).size !== keys.length) return branches;
  if (keys.some((key) => !Object.hasOwn(base.properties, key))) return branches;

  return branches.map((branch, index) => ({
    ...branch,
    properties: {
      ...(branch.properties ?? {}),
      ...Object.fromEntries(keys.filter((_, other) => other !== index).map((key) => [key, false])),
    },
  }));
}

function expandCompositions(schema, path, dereferenceRootRefs = false, seen = new Set()) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return [schema];

  if (dereferenceRootRefs && typeof schema.$ref === 'string') {
    if (seen.has(schema.$ref))
      throw new Error(`Recursive composition through ${schema.$ref} at ${path}`);
    const nextSeen = new Set(seen).add(schema.$ref);
    const { $ref, ...siblings } = schema;
    const resolved = resolveDefinition($ref);
    return expandCompositions(mergeSchemas(resolved, siblings, path), path, true, nextSeen);
  }

  const { allOf, oneOf, anyOf, ...base } = schema;
  if (oneOf && anyOf) {
    throw new Error(`Cannot combine oneOf and anyOf at ${path}`);
  }

  let alternatives = [base];
  if (allOf) {
    for (const [index, part] of allOf.entries()) {
      const choices = expandCompositions(part, `${path}/allOf/${index}`, true, seen);
      alternatives = alternatives.flatMap((current) =>
        choices.map((choice) => mergeSchemas(current, choice, path)),
      );
    }
  }

  const unionBranches = oneOf ?? anyOf;
  if (unionBranches) {
    if (oneOf) stats.oneOf += 1;
    if (anyOf) stats.anyOf += 1;
    let choices = unionBranches.flatMap((branch, index) =>
      expandCompositions(
        branch,
        `${path}/${oneOf ? 'oneOf' : 'anyOf'}/${index}`,
        dereferenceRootRefs || Boolean(allOf) || Object.keys(base).length > 0,
        seen,
      ),
    );
    if (oneOf) choices = makeRequiredKeyAlternativesExclusive(choices, base);
    alternatives = alternatives.flatMap((current) =>
      choices.map((choice) => mergeSchemas(current, choice, path)),
    );
  }

  return alternatives;
}

function resolveEnum(schema, seen = new Set()) {
  if (!schema || typeof schema !== 'object') return null;
  if (Array.isArray(schema.enum)) return schema.enum;
  if (typeof schema.$ref === 'string') {
    if (seen.has(schema.$ref)) return null;
    const nextSeen = new Set(seen).add(schema.$ref);
    return resolveEnum(resolveDefinition(schema.$ref), nextSeen);
  }
  return null;
}

function makeStringPattern(schema, path) {
  const negative = schema.not ? resolveEnum(schema.not) : null;
  if (schema.not && !negative) {
    throw new Error(`Only not-enum can be converted to a string pattern at ${path}`);
  }
  const pattern = schema.pattern;
  if (!negative) return pattern;

  const escaped = negative.map((value) => {
    if (typeof value !== 'string') {
      throw new Error(`Cannot convert non-string not-enum at ${path}`);
    }
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  });
  const positiveLookahead = pattern ? `(?=${pattern})` : '';
  return `^(?!(?:${escaped.join('|')})$)${positiveLookahead}[\\s\\S]*$`;
}

function convertField(schema, path, required) {
  if (schema === false) {
    throw new Error(`A forbidden property cannot be represented as a field at ${path}`);
  }
  const field = convertSchema(schema, path);
  if (required) field.required = true;
  if (schema && typeof schema === 'object' && Object.hasOwn(schema, 'default')) {
    field.default = schema.default;
  }
  return field;
}

function convertPropertyNames(schema, path) {
  if (schema && typeof schema === 'object' && typeof schema.$ref === 'string') {
    schema = resolveDefinition(schema.$ref);
  }
  const keySchema = convertSchema(schema, path);
  if (keySchema.type !== 'string' || !keySchema.pattern) {
    throw new Error(`propertyNames must convert to a patterned string at ${path}`);
  }
  return keySchema.pattern;
}

function convertSchema(schema, path) {
  if (schema === true) return { type: 'dynamic' };
  if (schema === false) throw new Error(`False schemas are unsupported at ${path}`);

  const alternatives = expandCompositions(schema, path);
  if (alternatives.length > 1) {
    return {
      type: 'union',
      union: alternatives.map((alternative, index) =>
        convertSingle(alternative, `${path}/branch/${index}`),
      ),
    };
  }
  return convertSingle(alternatives[0], path);
}

function convertSingle(schema, path) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
    throw new Error(`Expected a JSON Schema object at ${path}`);
  }

  if (typeof schema.$ref === 'string') {
    const siblings = Object.keys(schema).filter((key) => key !== '$ref');
    if (siblings.length > 0) {
      throw new Error(`$ref siblings require composition at ${path}`);
    }
    return { type: 'ref', ref: refName(schema.$ref) };
  }

  if (Array.isArray(schema.enum)) {
    return { type: 'enum', enum: schema.enum };
  }
  if (Object.hasOwn(schema, 'const')) {
    return { type: 'const', const: schema.const };
  }

  const schemaType = schema.type;
  if (Array.isArray(schemaType)) {
    const union = schemaType.map((type) =>
      convertSingle({ ...schema, type }, `${path}/type/${type}`),
    );
    return { type: 'union', union };
  }

  let node;
  if (schemaType === 'object') {
    const properties = schema.properties;
    const hasProperties = properties !== undefined;
    if (schema.propertyNames && hasProperties) {
      throw new Error(`propertyNames with explicit properties is unsupported at ${path}`);
    }

    if (!hasProperties && (schema.propertyNames || schema.additionalProperties !== undefined)) {
      const valueSchema =
        schema.additionalProperties === undefined ? true : schema.additionalProperties;
      if (valueSchema === false) {
        node = { type: 'object', fields: {}, additionalProperties: false };
      } else {
        node = { type: 'map', of: convertSchema(valueSchema, `${path}/additionalProperties`) };
        if (schema.propertyNames) {
          node.keyPattern = convertPropertyNames(schema.propertyNames, `${path}/propertyNames`);
        }
      }
    } else {
      node = { type: 'object', fields: {} };
      const required = new Set(schema.required ?? []);
      for (const [name, fieldSchema] of Object.entries(properties ?? {})) {
        if (fieldSchema === false) {
          if (schema.additionalProperties !== false && schema.unevaluatedProperties !== false) {
            throw new Error(`Cannot forbid ${name} while allowing other properties at ${path}`);
          }
          continue;
        }
        node.fields[name] = convertField(
          fieldSchema,
          `${path}/properties/${name}`,
          required.has(name),
        );
      }
      for (const name of required) {
        if (!Object.hasOwn(node.fields, name)) {
          node.fields[name] = { type: 'dynamic', required: true };
        }
      }
      if (schema.additionalProperties !== undefined) {
        node.additionalProperties =
          schema.additionalProperties === false
            ? false
            : schema.additionalProperties === true
              ? true
              : convertSchema(schema.additionalProperties, `${path}/additionalProperties`);
      } else if (schema.unevaluatedProperties === false) {
        node.additionalProperties = false;
      } else {
        node.additionalProperties = true;
      }
    }
  } else if (schemaType === 'array') {
    if (Array.isArray(schema.items)) {
      throw new Error(`Tuple items are unsupported at ${path}`);
    }
    node = {
      type: 'array',
      of: convertSchema(schema.items ?? true, `${path}/items`),
    };
    if (schema.uniqueItems !== undefined) node.uniqueItems = schema.uniqueItems;
  } else if (
    schemaType === 'string' ||
    schemaType === 'number' ||
    schemaType === 'integer' ||
    schemaType === 'boolean'
  ) {
    node = { type: schemaType };
  } else if (schemaType === undefined) {
    node = { type: 'dynamic' };
  } else {
    throw new Error(`Unsupported JSON Schema type "${schemaType}" at ${path}`);
  }

  if (schema.propertyNames && schemaType !== 'object') {
    throw new Error(`propertyNames is only supported for objects at ${path}`);
  }
  if (
    schema.unevaluatedProperties !== undefined &&
    schema.unevaluatedProperties !== false &&
    schema.unevaluatedProperties !== true
  ) {
    throw new Error(`Schema-valued unevaluatedProperties is unsupported at ${path}`);
  }

  for (const key of ['minimum', 'maximum', 'minLength', 'maxLength', 'minItems', 'maxItems']) {
    if (schema[key] !== undefined) node[key] = schema[key];
  }
  if (schema.pattern !== undefined || schema.not !== undefined) {
    if (node.type !== 'string') {
      throw new Error(`pattern/not can only be converted for strings at ${path}`);
    }
    const pattern = makeStringPattern(schema, path);
    if (pattern !== undefined) node.pattern = pattern;
  }

  const supported = new Set([
    '$ref',
    'type',
    'properties',
    'required',
    'additionalProperties',
    'propertyNames',
    'unevaluatedProperties',
    'items',
    'uniqueItems',
    'enum',
    'const',
    'default',
    'minimum',
    'maximum',
    'minLength',
    'maxLength',
    'minItems',
    'maxItems',
    'pattern',
    'not',
  ]);
  for (const key of Object.keys(schema)) {
    if (!supported.has(key)) {
      throw new Error(`Unsupported JSON Schema keyword "${key}" at ${path}`);
    }
  }
  return node;
}

const types = {};
for (const [name, definition] of Object.entries(definitions)) {
  const generatedName = name;
  if (Object.hasOwn(types, generatedName)) {
    throw new Error(`Generated type name collision: ${generatedName}`);
  }
  types[generatedName] = convertSchema(definition, `/$defs/${name}`);
}

const output = {
  'adc-version': '0.1',
  id: 'adc:core',
  version: '0.1.0',
  root: { type: 'dynamic' },
  types,
};

await writeFile(
  outputPath,
  `# Auto-generated by scripts/adc/gen-core.mjs; DO NOT EDIT.\n${stringify(output, { lineWidth: 100 })}`,
  'utf8',
);
console.log(`[OK] Generated ADC core types -> ${outputPath}`);
if (stats.oneOf > 0) {
  console.warn(
    `[WARN] Converted ${stats.oneOf} JSON Schema oneOf groups to ADC union; ` +
      'overlapping alternatives are not exclusive in ADC union.',
  );
}
