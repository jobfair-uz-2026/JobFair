-- =====================================================================
-- JOB FAIR v2 — migration 002
-- Baholash yo'nalishlari, sayt matnlari, dizayn, fayl hajmi, foydalanuvchilar
-- Supabase → SQL Editor ga to'liq qo'yib, Run bosing. Bir marta ishga tushiriladi.
-- =====================================================================

-- ---------- 1. BAHOLASH YO'NALISHLARI ----------
create table criteria (
  id          uuid primary key default gen_random_uuid(),
  name        jsonb not null check (name ? 'uz' and name ? 'ru' and name ? 'en'),
  sort_order  int not null default 0,
  is_active   boolean not null default true,
  legacy_key  text unique,
  created_at  timestamptz not null default now()
);

insert into criteria (name, sort_order, legacy_key) values
 ('{"uz":"Mutaxassislik bo''yicha bilim","ru":"Профессиональные знания","en":"Subject knowledge"}', 1, 'expertise'),
 ('{"uz":"Texnik va amaliy ko''nikmalar","ru":"Технические и практические навыки","en":"Technical and practical skills"}', 2, 'technical'),
 ('{"uz":"Muloqot va fikrlash qobiliyati","ru":"Коммуникация и мышление","en":"Communication and reasoning"}', 3, 'communication'),
 ('{"uz":"Muammolarni hal qilish","ru":"Решение проблем","en":"Problem solving"}', 4, 'problem_solving'),
 ('{"uz":"Jamoada ishlash","ru":"Работа в команде","en":"Teamwork"}', 5, 'teamwork'),
 ('{"uz":"O''rganishga intilish","ru":"Стремление к обучению","en":"Willingness to learn"}', 6, 'learning'),
 ('{"uz":"Motivatsiya va qiziqish","ru":"Мотивация и заинтересованность","en":"Motivation and interest"}', 7, 'motivation'),
 ('{"uz":"Kompaniya madaniyatiga moslik","ru":"Соответствие культуре компании","en":"Company culture fit"}', 8, 'culture_fit');

create table evaluation_scores (
  evaluation_id uuid not null references evaluations(id) on delete cascade,
  criterion_id  uuid not null references criteria(id),
  score         smallint not null check (score between 1 and 5),
  primary key (evaluation_id, criterion_id)
);

-- Eski baholarni yangi tuzilmaga ko'chirish
insert into evaluation_scores (evaluation_id, criterion_id, score)
select e.id, c.id, v.score
from evaluations e
cross join lateral (values
  ('expertise', e.score_expertise), ('technical', e.score_technical),
  ('communication', e.score_communication), ('problem_solving', e.score_problem_solving),
  ('teamwork', e.score_teamwork), ('learning', e.score_learning),
  ('motivation', e.score_motivation), ('culture_fit', e.score_culture_fit)
) as v(k, score)
join criteria c on c.legacy_key = v.k;

alter table evaluations drop column average_score;
alter table evaluations
  drop column score_expertise, drop column score_technical, drop column score_communication,
  drop column score_problem_solving, drop column score_teamwork, drop column score_learning,
  drop column score_motivation, drop column score_culture_fit;
alter table evaluations add column average_score numeric(3,2);

update evaluations e set average_score = (
  select round(avg(score)::numeric, 2) from evaluation_scores s where s.evaluation_id = e.id);

-- O'rtacha ballni avtomatik hisoblash
create or replace function recalc_evaluation_average() returns trigger
language plpgsql security definer set search_path = public as $$
declare eid uuid := coalesce(new.evaluation_id, old.evaluation_id);
begin
  update evaluations set average_score = (
    select round(avg(score)::numeric, 2) from evaluation_scores where evaluation_id = eid)
  where id = eid;
  return null;
end $$;

create trigger evaluation_scores_avg
  after insert or update or delete on evaluation_scores
  for each row execute function recalc_evaluation_average();

-- Xodim o'chirilsa, uning baholari va izohlari saqlanib qoladi
alter table evaluations alter column evaluator_id drop not null;
alter table evaluations drop constraint evaluations_evaluator_id_fkey;
alter table evaluations add constraint evaluations_evaluator_id_fkey
  foreign key (evaluator_id) references profiles(id) on delete set null;
alter table candidate_notes alter column author_id drop not null;
alter table candidate_notes drop constraint candidate_notes_author_id_fkey;
alter table candidate_notes add constraint candidate_notes_author_id_fkey
  foreign key (author_id) references profiles(id) on delete set null;

-- Baholashni bitta so'rovda saqlash (RLS qoidalari amal qiladi)
create or replace function save_evaluation(p jsonb) returns uuid
language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  if jsonb_typeof(p->'scores') <> 'object' or (select count(*) from jsonb_object_keys(p->'scores')) = 0 then
    raise exception 'SCORES_REQUIRED';
  end if;
  insert into evaluations (candidate_id, evaluator_id, vacancy_id, decision, comment)
  values ((p->>'candidate_id')::uuid, auth.uid(), nullif(p->>'vacancy_id','')::uuid,
          (p->>'decision')::candidate_status, nullif(trim(p->>'comment'), ''))
  returning id into v_id;
  insert into evaluation_scores (evaluation_id, criterion_id, score)
  select v_id, key::uuid, value::smallint from jsonb_each_text(p->'scores');
  return v_id;
end $$;

-- ---------- 2. SAYT MATNLARI VA DIZAYN ----------
create table app_texts (
  key        text primary key,
  uz         text,
  ru         text,
  en         text,
  updated_at timestamptz not null default now()
);

create table app_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}',
  updated_at timestamptz not null default now()
);
insert into app_settings (id, data) values (1, '{}');

-- Fon rasmlari va logotip uchun ochiq bucket
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('site-assets', 'site-assets', true, 5242880, array['image/jpeg','image/png','image/webp'])
on conflict (id) do nothing;

-- ---------- 3. FAYL HAJMI ----------
create or replace function storage_usage() returns bigint
language sql stable security definer set search_path = public, storage as $$
  select case when my_role() in ('super_admin','hr_manager')
    then coalesce(sum((metadata->>'size')::bigint), 0) else null end
  from storage.objects
$$;

create or replace function storage_size_of(paths text[]) returns bigint
language sql stable security definer set search_path = public, storage as $$
  select case when my_role() = 'super_admin'
    then coalesce(sum((metadata->>'size')::bigint), 0) else null end
  from storage.objects where bucket_id = 'candidate-docs' and name = any(paths)
$$;

-- ---------- 4. QR: yakunlangan kampaniya uchun alohida xabar ----------
create or replace function register_candidate(p jsonb)
returns text language plpgsql security definer set search_path = public as $$
declare
  v_campaign uuid;
  v_active   boolean;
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
  if nullif(p->>'campaign_code','') is not null then
    select id, is_active into v_campaign, v_active from qr_campaigns where code = p->>'campaign_code';
    if v_campaign is null then raise exception 'INVALID_CAMPAIGN'; end if;
    if not v_active then raise exception 'CAMPAIGN_CLOSED'; end if;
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
  when unique_violation then raise exception 'DUPLICATE_PHONE';
end $$;

-- ---------- 5. FOYDALANUVCHILAR: Super admin profilni tahrirlaydi ----------
create or replace function admin_update_profile(
  target uuid, p_full_name text, p_role user_role, p_dept uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if my_role() is distinct from 'super_admin' then raise exception 'FORBIDDEN'; end if;
  if target = auth.uid() and (p_role is distinct from 'super_admin' or not p_active) then
    raise exception 'SELF_LOCKOUT';
  end if;
  update profiles set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    role = p_role,
    department_id = case when p_role = 'dept_rep' then p_dept else null end,
    is_active = p_active
  where id = target;
end $$;

-- ---------- 6. RLS ----------
alter table criteria          enable row level security;
alter table evaluation_scores enable row level security;
alter table app_texts         enable row level security;
alter table app_settings      enable row level security;

create policy crit_read  on criteria for select to authenticated using (my_role() is not null);
create policy crit_write on criteria for all to authenticated
  using (my_role() in ('super_admin','hr_manager')) with check (my_role() in ('super_admin','hr_manager'));

create policy score_read on evaluation_scores for select to authenticated
  using (exists (select 1 from evaluations e where e.id = evaluation_id));
create policy score_insert on evaluation_scores for insert to authenticated
  with check (exists (select 1 from evaluations e where e.id = evaluation_id
                      and (e.evaluator_id = auth.uid() or my_role() = 'super_admin')));
create policy score_update on evaluation_scores for update to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');
create policy score_delete on evaluation_scores for delete to authenticated
  using (my_role() = 'super_admin');

create policy texts_read  on app_texts for select to anon, authenticated using (true);
create policy texts_write on app_texts for all to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');

create policy settings_read  on app_settings for select to anon, authenticated using (true);
create policy settings_write on app_settings for update to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');

-- Izohlarni Super admin tahrirlaydi va o'chiradi
create policy notes_update on candidate_notes for update to authenticated
  using (my_role() = 'super_admin') with check (my_role() = 'super_admin');
create policy notes_delete on candidate_notes for delete to authenticated
  using (my_role() = 'super_admin');

-- Storage: sayt rasmlari
create policy assets_public_read on storage.objects for select to anon, authenticated
  using (bucket_id = 'site-assets');
create policy assets_admin_write on storage.objects for insert to authenticated
  with check (bucket_id = 'site-assets' and my_role() = 'super_admin');
create policy assets_admin_update on storage.objects for update to authenticated
  using (bucket_id = 'site-assets' and my_role() = 'super_admin');
create policy assets_admin_delete on storage.objects for delete to authenticated
  using (bucket_id = 'site-assets' and my_role() = 'super_admin');

-- ---------- 7. API ruxsatlari ----------
grant select, insert, update, delete on criteria, evaluation_scores, app_texts, app_settings to authenticated;
grant select on app_texts, app_settings to anon;
grant execute on function save_evaluation(jsonb), storage_usage(), storage_size_of(text[]),
  admin_update_profile(uuid, text, user_role, uuid, boolean) to authenticated;
revoke execute on function register_candidate(jsonb) from public;
grant execute on function register_candidate(jsonb) to anon, authenticated;
