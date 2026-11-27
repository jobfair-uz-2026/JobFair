import type { Candidate, Vacancy } from './types';

const norm = (s: string) => s.toLowerCase().trim();

/** Nomzod ko'nikmalari va vakansiya talablari kesishmasi bo'yicha 0–100 ball. */
export function matchScore(c: Candidate, v: Vacancy): number {
  const req = v.required_skills.map(norm).filter(Boolean);
  if (!req.length) return 0;
  const text = [
    ...c.technical_skills, ...c.software_skills,
    c.major, c.preferred_position ?? '', c.interests ?? '',
  ].map(norm).join(' | ');
  const hits = req.filter((r) => text.includes(r)).length;
  return Math.round((hits / req.length) * 100);
}
