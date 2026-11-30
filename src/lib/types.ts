export type Lang = 'uz' | 'ru' | 'en';
export type ML = Record<Lang, string>;

export type Role = 'super_admin' | 'hr_manager' | 'dept_rep' | 'registration_officer';
export const ROLES: Role[] = ['super_admin', 'hr_manager', 'dept_rep', 'registration_officer'];

export const STATUSES = [
  'new', 'interviewed', 'offer', 'internship', 'talent_pool', 'second_interview', 'rejected',
] as const;
export type Status = (typeof STATUSES)[number];

export const DECISIONS: Status[] = ['offer', 'internship', 'talent_pool', 'second_interview', 'rejected'];

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: Role | null;
  department_id: string | null;
  language: Lang;
  is_active: boolean;
  created_at?: string;
}

export interface Department { id: string; name: ML }

export interface Vacancy {
  id: string;
  department_id: string | null;
  title: ML;
  description: ML;
  required_skills: string[];
  is_active: boolean;
}

export interface Campaign {
  id: string;
  code: string;
  name: string;
  university: string | null;
  event_date: string | null;
  is_active: boolean;
  created_at: string;
}

export interface Criterion {
  id: string;
  name: ML;
  sort_order: number;
  is_active: boolean;
}

export interface Candidate {
  id: string;
  candidate_code: string;
  full_name: string;
  phone: string;
  email: string;
  birth_date: string | null;
  gender: string | null;
  university: string;
  faculty: string | null;
  department_name: string | null;
  major: string;
  study_year: number | null;
  education_format: string | null;
  graduation_year: number | null;
  preferred_position: string | null;
  interests: string | null;
  technical_skills: string[];
  software_skills: string[];
  languages: string[];
  english_level: string | null;
  work_experience: string | null;
  internship_experience: string | null;
  career_expectations: string | null;
  cv_path: string | null;
  certificate_paths: string[];
  linkedin_url: string | null;
  available_internship: boolean;
  available_fulltime: boolean;
  consent_at: string;
  preferred_language: Lang;
  campaign_id: string | null;
  status: Status;
  assigned_department_id: string | null;
  recommended_vacancy_id: string | null;
  created_at: string;
  evaluations?: { average_score: number | null }[];
}

export interface Score { criterion_id: string; score: number }

export interface Evaluation {
  id: string;
  candidate_id: string;
  evaluator_id: string | null;
  vacancy_id: string | null;
  average_score: number | null;
  decision: Status;
  comment: string | null;
  interviewed_at: string;
  profiles?: { full_name: string } | null;
  evaluation_scores?: Score[];
}

export interface Note {
  id: string;
  body: string;
  follow_up_at: string | null;
  created_at: string;
  profiles?: { full_name: string } | null;
}

export const ml = (v: Partial<ML> | null | undefined, lang: string) =>
  (v && (v[lang as Lang] || v.uz || v.en || v.ru)) || '';

export const avg = (c: Candidate): number | null => {
  const e = (c.evaluations ?? []).filter((x) => x.average_score !== null);
  if (!e.length) return null;
  return e.reduce((s, x) => s + Number(x.average_score), 0) / e.length;
};

export const allFiles = (c: Pick<Candidate, 'cv_path' | 'certificate_paths'>) =>
  [c.cv_path, ...(c.certificate_paths ?? [])].filter(Boolean) as string[];
