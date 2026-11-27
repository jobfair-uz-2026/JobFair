-- =====================================================================
-- JOB FAIR – Candidate Management System
-- Supabase migration 001: schema, roles, RLS, public registration
-- Supabase Dashboard → SQL Editor ga to'liq qo'yib, Run bosing.
-- =====================================================================

-- ---------- ENUMS ----------
create type user_role as enum (
  'super_admin', 'hr_manager', 'dept_rep', 'registration_officer'
);

create type candidate_status as enum (
  'new',               -- Yangi ro'yxatdan o'tgan
  'interviewed',       -- Suhbatdan o'tgan
  'offer',             -- Ishga taklif qilish
  'internship',        -- Amaliyotga tavsiya qilish
  'talent_pool',       -- Kelgusidagi vakansiyalar uchun
  'second_interview',  -- Qo'shimcha suhbat kerak
  'rejected'           -- Mos emas
);

create type app_language as enum ('uz', 'ru', 'en');

-- ---------- DEPARTMENTS & VACANCIES (ko'p tilli: {"uz":..,"ru":..,"en":..}) ----------
create table departments (
  id          uuid primary key default gen_random_uuid(),
  name        jsonb not null check (name ? 'uz' and name ? 'ru' and name ? 'en'),
  created_at  timestamptz not null default now()
);

create table vacancies (
  id               uuid primary key default gen_random_uuid(),
  department_id    uuid references departments(id) on delete set null,
  title            jsonb not null check (title ? 'uz' and title ? 'ru' and title ? 'en'),
  description      jsonb not null default '{"uz":"","ru":"","en":""}',
  required_skills  text[] not null default '{}',
  is_active        boolean not null default true,
  created_at       timestamptz not null default now()
);

-- ---------- STAFF PROFILES ----------
create table profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  full_name      text not null default '',
  email          text,
  role           user_role,                 -- NULL = hali rol berilmagan, hech narsaga kirolmaydi
  department_id  uuid references departments(id) on delete set null,
  language       app_language not null default 'uz',
  is_active      boolean not null default true,
  created_at     timestamptz not null default now()
);

-- Yangi auth foydalanuvchi uchun avtomatik profil (rolsiz)
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, full_name, email)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), new.email);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- ---------- QR CAMPAIGNS ----------
create table qr_campaigns (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,        -- /register?c=TATU-2026
  name        text not null,
  university  text,
  event_date  date,
  is_active   boolean not null default true,
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now()
);

-- ---------- CANDIDATES ----------
create sequence candidate_code_seq;

create table candidates (
  id                      uuid primary key default gen_random_uuid(),
  candidate_code          text not null unique,      -- JF-2026-00001 (trigger)
  -- Shaxsiy
  full_name               text not null check (length(trim(full_name)) >= 3),
  phone                   text not null,             -- +998XXXXXXXXX formatida saqlanadi
  email                   text not null,
  birth_date              date,
  gender                  text check (gender in ('male','female')),
  -- Ta'lim
  university              text not null,
  faculty                 text,
  department_name         text,
  major                   text not null,
  study_year              smallint check (study_year between 1 and 6),
  education_format        text check (education_format in ('full_time','part_time','evening','distance')),
  graduation_year         smallint check (graduation_year between 2000 and 2100),
  -- Kasbiy
  preferred_position      text,
  interests               text,
  technical_skills        text[] not null default '{}',
  software_skills         text[] not null default '{}',
  languages               text[] not null default '{}',
  english_level           text check (english_level in ('none','A1','A2','B1','B2','C1','C2')),
  work_experience         text,
  internship_experience   text,
  career_expectations     text,
  -- Hujjatlar (Storage yo'llari)
  cv_path                 text,
  certificate_paths       text[] not null default '{}',
  linkedin_url            text,
  -- Qo'shimcha
  available_internship    boolean not null default false,
  available_fulltime      boolean not null default false,
  consent_given           boolean not null check (consent_given),
  consent_at              timestamptz not null default now(),
  preferred_language      app_language not null default 'uz',
  campaign_id             uuid references qr_campaigns(id) on delete set null,
  registered_by           uuid references profiles(id) on delete set null, -- NULL = o'zi QR orqali
  -- Jarayon
  status                  candidate_status not null default 'new',
  assigned_department_id  uuid references departments(id) on delete set null,
  recommended_vacancy_id  uuid references vacancies(id) on delete set null,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now()
);

-- Takroriy ro'yxatdan o'tishni oldini olish
create unique index candidates_phone_uniq on candidates (phone);
create unique index candidates_email_uniq on candidates (lower(email));
create index candidates_status_idx on candidates (status);
create index candidates_dept_idx on candidates (assigned_department_id);

create or replace function set_candidate_code() returns trigger
language plpgsql as $$
begin
  if new.candidate_code is null then
    new.candidate_code := 'JF-' || extract(year from now())::int || '-'
                          || lpad(nextval('candidate_code_seq')::text, 5, '0');
  end if;
  return new;
end $$;

create trigger candidates_set_code
  before insert on candidates
  for each row execute function set_candidate_code();

create or replace function touch_updated_at() returns trigger
language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

create trigger candidates_touch
  before update on candidates
  for each row execute function touch_updated_at();

-- ---------- INTERVIEWS & EVALUATIONS (8 mezon, 1–5 yulduz) ----------
create table evaluations (
  id                       uuid primary key default gen_random_uuid(),
  candidate_id             uuid not null references candidates(id) on delete cascade,
  evaluator_id             uuid not null references profiles(id),
  vacancy_id               uuid references vacancies(id) on delete set null, -- "Qaysi lavozimga mos?"
  score_expertise          smallint not null check (score_expertise between 1 and 5),     -- Mutaxassislik bo'yicha bilim
  score_technical          smallint not null check (score_technical between 1 and 5),     -- Texnik va amaliy ko'nikmalar
  score_communication      smallint not null check (score_communication between 1 and 5), -- Muloqot va fikrlash
  score_problem_solving    smallint not null check (score_problem_solving between 1 and 5),
  score_teamwork           smallint not null check (score_teamwork between 1 and 5),
  score_learning           smallint not null check (score_learning between 1 and 5),      -- O'rganishga intilish
  score_motivation         smallint not null check (score_motivation between 1 and 5),
  score_culture_fit        smallint not null check (score_culture_fit between 1 and 5),
  average_score            numeric(3,2) generated always as (
    (score_expertise + score_technical + score_communication + score_problem_solving
     + score_teamwork + score_learning + score_motivation + score_culture_fit) / 8.0
  ) stored,
  decision                 candidate_status not null
                           check (decision not in ('new','interviewed')),
  comment                  text,
  interviewed_at           timestamptz not null default now(),
  created_at               timestamptz not null default now(),
  updated_at               timestamptz not null default now()
);

create index evaluations_candidate_idx on evaluations (candidate_id);

create trigger evaluations_touch
  before update on evaluations
  for each row execute function touch_updated_at();

-- Baholash kiritilganda nomzod holatini avtomatik yangilash
create or replace function apply_evaluation_decision() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update candidates
     set status = new.decision,
         recommended_vacancy_id = coalesce(new.vacancy_id, recommended_vacancy_id)
   where id = new.candidate_id;
  return new;
end $$;

create trigger evaluations_apply_decision
  after insert or update of decision, vacancy_id on evaluations
  for each row execute function apply_evaluation_decision();

-- ---------- FOLLOW-UP / IZOHLAR ----------
create table candidate_notes (
  id            uuid primary key default gen_random_uuid(),
  candidate_id  uuid not null references candidates(id) on delete cascade,
  author_id     uuid not null references profiles(id),
  body          text not null,
  follow_up_at  date,                       -- keyingi bog'lanish sanasi
  created_at    timestamptz not null default now()
);

-- =====================================================================
-- ROLE HELPERS
-- =====================================================================
create or replace function my_role() returns user_role
language sql stable security definer set search_path = public as $$
  select role from profiles where id = auth.uid() and is_active
$$;

create or replace function my_department() returns uuid
language sql stable security definer set search_path = public as $$
  select department_id from profiles where id = auth.uid() and is_active
$$;

-- dept_rep faqat o'z bo'limiga biriktirilgan nomzodlarni ko'radi
create or replace function can_see_candidate(cid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select case my_role()
    when 'super_admin' then true
    when 'hr_manager' then true
    when 'registration_officer' then true
    when 'dept_rep' then exists (
      select 1 from candidates c
       where c.id = cid and c.assigned_department_id = my_department())
    else false
  end
$$;

-- =====================================================================
-- ROW LEVEL SECURITY
-- =====================================================================
alter table departments     enable row level security;
alter table vacancies       enable row level security;
alter table profiles        enable row level security;
alter table qr_campaigns    enable row level security;
alter table candidates      enable row level security;
alter table evaluations     enable row level security;
alter table candidate_notes enable row level security;

-- Departments / vacancies: hamma xodim o'qiydi, super_admin boshqaradi.
-- Faol vakansiyalar ommaviy sahifa uchun anon'ga ham ochiq.
create policy dep_read  on departments for select to authenticated using (my_role() is not null);
create policy dep_write on departments for all    to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');

create policy vac_read_staff  on vacancies for select to authenticated using (my_role() is not null);
create policy vac_read_public on vacancies for select to anon using (is_active);
create policy vac_write on vacancies for all to authenticated
  using (my_role() in ('super_admin','hr_manager'))
  with check (my_role() in ('super_admin','hr_manager'));

-- Profiles: o'zini ko'radi, til o'zgartiradi; super_admin hammasini boshqaradi
-- Xodimlar bir-birining ismini ko'radi (baholovchi nomi uchun)
create policy prof_read_self  on profiles for select to authenticated
  using (id = auth.uid() or my_role() is not null);
create policy prof_admin_all  on profiles for all to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');
create policy prof_update_self on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());
-- O'z rolini/bo'limini o'zgartira olmasligi uchun: faqat ruxsat etilgan ustunlar
revoke update on profiles from authenticated;
grant update (full_name, language) on profiles to authenticated;
-- super_admin rol berishi uchun alohida RPC (pastda)

-- QR campaigns
create policy qr_read  on qr_campaigns for select to authenticated using (my_role() is not null);
create policy qr_write on qr_campaigns for all to authenticated
  using (my_role() in ('super_admin','hr_manager'))
  with check (my_role() in ('super_admin','hr_manager'));

-- Candidates
create policy cand_read on candidates for select to authenticated
  using (can_see_candidate(id));
create policy cand_insert on candidates for insert to authenticated
  with check (my_role() in ('super_admin','hr_manager','registration_officer'));
create policy cand_update on candidates for update to authenticated
  using (my_role() in ('super_admin','hr_manager'))
  with check (my_role() in ('super_admin','hr_manager'));
create policy cand_delete on candidates for delete to authenticated
  using (my_role() = 'super_admin');

-- Evaluations: registration_officer umuman yozolmaydi (ballarni o'zgartira olmaydi)
create policy eval_read on evaluations for select to authenticated
  using (my_role() in ('super_admin','hr_manager')
         or (my_role() = 'dept_rep' and can_see_candidate(candidate_id)));
create policy eval_insert on evaluations for insert to authenticated
  with check (evaluator_id = auth.uid()
              and (my_role() in ('super_admin','hr_manager')
                   or (my_role() = 'dept_rep' and can_see_candidate(candidate_id))));
create policy eval_update on evaluations for update to authenticated
  using ((evaluator_id = auth.uid() and my_role() in ('super_admin','hr_manager','dept_rep'))
         or my_role() = 'super_admin')
  with check ((evaluator_id = auth.uid() and my_role() in ('super_admin','hr_manager','dept_rep'))
         or my_role() = 'super_admin');
create policy eval_delete on evaluations for delete to authenticated
  using (my_role() = 'super_admin');

-- Notes
create policy notes_read on candidate_notes for select to authenticated
  using (my_role() in ('super_admin','hr_manager')
         or (my_role() = 'dept_rep' and can_see_candidate(candidate_id)));
create policy notes_insert on candidate_notes for insert to authenticated
  with check (author_id = auth.uid()
              and (my_role() in ('super_admin','hr_manager')
                   or (my_role() = 'dept_rep' and can_see_candidate(candidate_id))));

-- =====================================================================
-- RPC: super_admin rol beradi
-- =====================================================================
create or replace function set_user_role(target uuid, new_role user_role, dept uuid default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'super_admin' then
    raise exception 'FORBIDDEN';
  end if;
  update profiles set role = new_role, department_id = dept where id = target;
end $$;

-- =====================================================================
-- RPC: OMMAVIY RO'YXATDAN O'TISH (akkauntsiz, QR orqali)
-- Xatolar kod sifatida qaytadi -> frontend ularni 3 tilga tarjima qiladi:
--   CONSENT_REQUIRED, DUPLICATE_PHONE, DUPLICATE_EMAIL, INVALID_CAMPAIGN
-- =====================================================================
create or replace function register_candidate(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_campaign uuid;
  v_code     text;
  v_phone    text := regexp_replace(coalesce(p->>'phone',''), '[^0-9+]', '', 'g');
  v_email    text := lower(trim(coalesce(p->>'email','')));
begin
  if coalesce((p->>'consent_given')::boolean, false) is not true then
    raise exception 'CONSENT_REQUIRED';
  end if;

  if exists (select 1 from candidates where phone = v_phone) then
    raise exception 'DUPLICATE_PHONE';
  end if;
  if exists (select 1 from candidates where lower(email) = v_email) then
    raise exception 'DUPLICATE_EMAIL';
  end if;

  if p ? 'campaign_code' and nullif(p->>'campaign_code','') is not null then
    select id into v_campaign from qr_campaigns
     where code = p->>'campaign_code' and is_active;
    if v_campaign is null then raise exception 'INVALID_CAMPAIGN'; end if;
  end if;

  insert into candidates (
    full_name, phone, email, birth_date, gender,
    university, faculty, department_name, major, study_year, education_format, graduation_year,
    preferred_position, interests, technical_skills, software_skills, languages, english_level,
    work_experience, internship_experience, career_expectations,
    cv_path, certificate_paths, linkedin_url,
    available_internship, available_fulltime, consent_given,
    preferred_language, campaign_id
  ) values (
    trim(p->>'full_name'), v_phone, v_email,
    nullif(p->>'birth_date','')::date, nullif(p->>'gender',''),
    p->>'university', p->>'faculty', p->>'department_name', p->>'major',
    nullif(p->>'study_year','')::smallint, nullif(p->>'education_format',''),
    nullif(p->>'graduation_year','')::smallint,
    p->>'preferred_position', p->>'interests',
    coalesce(array(select jsonb_array_elements_text(p->'technical_skills')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p->'software_skills')), '{}'),
    coalesce(array(select jsonb_array_elements_text(p->'languages')), '{}'),
    nullif(p->>'english_level',''),
    p->>'work_experience', p->>'internship_experience', p->>'career_expectations',
    nullif(p->>'cv_path',''),
    coalesce(array(select jsonb_array_elements_text(p->'certificate_paths')), '{}'),
    nullif(p->>'linkedin_url',''),
    coalesce((p->>'available_internship')::boolean, false),
    coalesce((p->>'available_fulltime')::boolean, false),
    true,
    coalesce(nullif(p->>'preferred_language',''), 'uz')::app_language,
    v_campaign
  ) returning candidate_code into v_code;

  return v_code;
exception
  when unique_violation then
    -- ikki so'rov bir vaqtda kelsa
    raise exception 'DUPLICATE_PHONE';
end $$;

revoke all on function register_candidate(jsonb) from public;
grant execute on function register_candidate(jsonb) to anon, authenticated;

-- =====================================================================
-- STORAGE: CV va sertifikatlar (yopiq bucket)
-- Talaba faqat 'incoming/' ichiga yuklay oladi, o'qiy olmaydi.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('candidate-docs', 'candidate-docs', false, 10485760, array[
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'image/jpeg', 'image/png'
]) on conflict (id) do nothing;

create policy docs_anon_upload on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'candidate-docs' and (storage.foldername(name))[1] = 'incoming');

create policy docs_staff_read on storage.objects for select to authenticated
  using (bucket_id = 'candidate-docs' and my_role() is not null);

create policy docs_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'candidate-docs' and my_role() = 'super_admin');

-- =====================================================================
-- DASHBOARD uchun statistik view
-- =====================================================================
create or replace view dashboard_stats with (security_invoker = true) as
select
  count(*)                                                    as total,
  count(*) filter (where status <> 'new')                     as interviewed,
  count(*) filter (where status in ('new','second_interview')) as pending,
  count(*) filter (where status = 'offer')                    as offer,
  count(*) filter (where status = 'internship')               as internship,
  count(*) filter (where status = 'talent_pool')              as talent_pool,
  count(*) filter (where status = 'rejected')                 as rejected
from candidates;

-- =====================================================================
-- BOSHLANG'ICH MA'LUMOT: bo'limlar va vakansiyalar
-- =====================================================================
with d as (
  insert into departments (name) values
    ('{"uz":"Muhandislik","ru":"Инженерный отдел","en":"Engineering"}'),
    ('{"uz":"Ishlab chiqarish","ru":"Производство","en":"Production"}'),
    ('{"uz":"Sifat nazorati","ru":"Контроль качества","en":"Quality Control"}'),
    ('{"uz":"Axborot texnologiyalari","ru":"Информационные технологии","en":"IT"}'),
    ('{"uz":"Kadrlar bo''limi","ru":"Отдел кадров","en":"Human Resources"}'),
    ('{"uz":"Logistika","ru":"Логистика","en":"Logistics"}')
  returning id, name->>'en' as en
)
insert into vacancies (department_id, title, required_skills)
select d.id, v.title::jsonb, v.skills
from d join (values
  ('Engineering',     '{"uz":"Muhandis-konstruktor","ru":"Инженер-конструктор","en":"Design Engineer"}', array['AutoCAD','SolidWorks','Drafting']),
  ('Production',      '{"uz":"Texnolog","ru":"Технолог","en":"Process Technologist"}',                     array['Process planning','Lean']),
  ('Quality Control', '{"uz":"Sifat nazorati muhandisi","ru":"Инженер по контролю качества","en":"Quality Engineer"}', array['ISO 9001','Measurement','SPC']),
  ('Engineering',     '{"uz":"Robototexnika mutaxassisi","ru":"Специалист по робототехнике","en":"Robotics Specialist"}', array['PLC','Robotics','Python']),
  ('IT',              '{"uz":"IT mutaxassisi","ru":"IT-специалист","en":"IT Specialist"}',                 array['Networking','SQL','Python']),
  ('Human Resources', '{"uz":"HR mutaxassisi","ru":"HR-специалист","en":"HR Specialist"}',                 array['Recruitment','Communication']),
  ('Logistics',       '{"uz":"Logistika mutaxassisi","ru":"Специалист по логистике","en":"Logistics Specialist"}', array['Supply chain','Excel','1C'])
) as v(dept, title, skills) on v.dept = d.en;
