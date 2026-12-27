// src/types/issue.ts
interface Issue {
  severity: 'error' | 'warning';
  code: string; // kebab-case，无前缀
  message: string;
  pointer?: string; // 实例或 ADC 文件中的 JSON Pointer
  source?: { file: string; line?: number | undefined; column?: number };
}

export type { Issue };
