/** 公开画廊 slug：对齐参考平台 6–30 位小写字母/数字/连字符规则。 */

export function slugify(input: string): string {
  const base = (input || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 24);
  return base.length >= 6 ? base : `atom-${base || 'app'}`.slice(0, 30);
}

export function isValidSlug(s: string): boolean {
  return /^[a-z0-9][a-z0-9-]{4,28}[a-z0-9]$/.test(s);
}

export function uniqueSlug(input: string, suffix?: string): string {
  const base = slugify(input).slice(0, 24);
  const s = suffix ? `${base}-${suffix}` : base;
  return s.slice(0, 30).replace(/-+$/, '');
}
