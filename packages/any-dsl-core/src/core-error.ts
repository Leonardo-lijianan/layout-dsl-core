class AdcCoreError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'AdcCoreError';
  }
}

export { AdcCoreError };
