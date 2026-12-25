type VisitFn = (obj: Record<string, unknown>, path: string) => void;

// 最小机制：两个 if，一个 visit，不产错、不返回东西
function walk(value: unknown, path: string, visit: VisitFn): void {
  if (Array.isArray(value)) {
    value.forEach((v, i) => walk(v, `${path}/${i}`, visit));
    return;
  }
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    visit(obj, path);                                   // 先回调当前对象
    for (const [k, v] of Object.entries(obj)) walk(v, `${path}/${k}`, visit);
  }
}

// $uniqueKeys 的 /layout/**/id：'**' 任意段（含零段），'*' 一段
function matchPointer(pattern: string, path: string): boolean {
  const p = pattern.split('/').filter(Boolean);
  const s = path.split('/').filter(Boolean);
  const go = (i: number, j: number): boolean => {
    if (i === p.length) return j === s.length;
    if (p[i] === '**') {
      for (let k = j; k <= s.length; k++) if (go(i + 1, k)) return true;
      return false;
    }
    if (j >= s.length) return false;
    if (p[i] !== '*' && p[i] !== s[j]) return false;
    return go(i + 1, j + 1);
  };
  return go(0, 0);
}

// 按 decl 给的 Pointer 煮目标集合；数组元素怎么取 key 由领域传，core 不认 'id'
function collectByPointer(
  project: unknown, pointer: string,
  keyOf: (item: Record<string, unknown>) => string | undefined
): Set<string> {
  let cur: unknown = project;
  for (const seg of pointer.split('/').filter(Boolean))
    cur = (cur as Record<string, unknown> | undefined)?.[seg];

  const out = new Set<string>();
  if (Array.isArray(cur)) {
    for (const it of cur)
      if (it && typeof it === 'object') {
        const k = keyOf(it as Record<string, unknown>);
        if (k) out.add(k);
      }
  } else if (cur && typeof cur === 'object') {
    for (const k of Object.keys(cur)) out.add(k);    // /dicts、/state 这类对象取 key
  }
  return out;
}

export type { VisitFn };
export { walk, matchPointer, collectByPointer };
