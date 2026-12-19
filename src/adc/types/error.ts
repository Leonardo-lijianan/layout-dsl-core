class SchemaError extends Error {
  constructor(message: string, cause?: unknown) {
    super(`[schema] ${message}`, { cause });
    this.name = 'SchemaError';
  }
}

interface LocatedError {
  keyword: string
  instancePath: string
  message: string
  params?: Record<string, unknown>
}

export { SchemaError };
export type { LocatedError };
