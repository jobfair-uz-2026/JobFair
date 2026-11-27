/** Har qanday yozuvni +998XXXXXXXXX ko'rinishiga keltiradi. Noto'g'ri bo'lsa null. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.length === 12 && d.startsWith('998')) return '+' + d;
  return null;
}

export const isEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export const splitList = (s: string) =>
  s.split(/[,;\n]/).map((x) => x.trim()).filter(Boolean);
