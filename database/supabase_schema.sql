-- Thiên Mệnh AI – Omni Destiny Intelligence
-- Production PostgreSQL / Supabase Migration Schema
-- Includes UUID keys, Foreign Keys, Indexes, Constraints, Timestamps, Soft Delete & RLS

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  full_name text not null,
  role text not null default 'user' check (role in ('user', 'admin')),
  preferred_language text not null default 'vi',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table if not exists public.user_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  bio text,
  current_goals jsonb not null default '[]'::jsonb,
  timezone_iana text not null default 'Asia/Ho_Chi_Minh',
  updated_at timestamptz not null default now()
);

create table if not exists public.birth_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  label text not null default 'Hồ sơ chính',
  full_name text not null,
  input_type text not null check (input_type in ('solar', 'lunar')),
  birth_year int not null check (birth_year between 1900 and 2100),
  birth_month int not null check (birth_month between 1 and 12),
  birth_day int not null check (birth_day between 1 and 31),
  birth_hour int not null check (birth_hour between 0 and 23),
  birth_minute int not null check (birth_minute between 0 and 59),
  is_lunar_leap_month boolean not null default false,
  time_certainty text not null check (time_certainty in ('exact', 'approximate', 'unknown')),
  gender_convention text not null check (gender_convention in ('male', 'female')),
  birth_place text not null,
  latitude double precision not null,
  longitude double precision not null,
  timezone_offset_hours double precision not null default 7,
  timezone_iana text not null default 'Asia/Ho_Chi_Minh',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index if not exists idx_birth_profiles_user on public.birth_profiles(user_id);

create table if not exists public.assessment_answers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  instrument_name text not null,
  instrument_version text not null,
  answers jsonb not null,
  completed_at timestamptz not null default now()
);
create index if not exists idx_assessment_answers_user on public.assessment_answers(user_id);

create table if not exists public.symbolic_readings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  birth_profile_id uuid references public.birth_profiles(id) on delete set null,
  system_type text not null check (system_type in ('tu_vi', 'bat_tu', 'kinh_dich', 'phong_thuy', 'numerology', 'western_astrology')),
  school_name text not null,
  rule_version text not null,
  epistemic_class text not null default 'SYMBOLIC',
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.psychological_reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  openness numeric(5,2) check (openness between 0 and 100),
  conscientiousness numeric(5,2) check (conscientiousness between 0 and 100),
  extraversion numeric(5,2) check (extraversion between 0 and 100),
  agreeableness numeric(5,2) check (agreeableness between 0 and 100),
  neuroticism numeric(5,2) check (neuroticism between 0 and 100),
  behavior_snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_sources (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  school text not null,
  version text not null,
  epistemic_class text not null,
  reference_note text not null,
  limitations text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.knowledge_rules (
  id uuid primary key default gen_random_uuid(),
  source_id uuid references public.knowledge_sources(id) on delete cascade,
  rule_code text not null,
  formula_summary text not null,
  applicability text not null,
  version text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.model_versions (
  id uuid primary key default gen_random_uuid(),
  model_name text not null unique,
  component text not null,
  description text,
  released_at timestamptz not null default now()
);

create table if not exists public.agent_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  question text not null,
  domain text not null,
  mode text not null check (mode in ('LIVE_GEMINI', 'DEMO_SAMPLE')),
  model_version text not null,
  overall_status text not null check (overall_status in ('COMPLETED', 'INSUFFICIENT_DATA')),
  synthesis jsonb not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_agent_sessions_user on public.agent_sessions(user_id);

create table if not exists public.agent_outputs (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.agent_sessions(id) on delete cascade,
  agent_id text not null,
  status text not null,
  epistemic_class text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.predictions (
  prediction_id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  prediction_category text not null,
  target_event text not null,
  success_definition text not null,
  prediction_probability numeric(5,4) not null check (prediction_probability between 0 and 1),
  baseline_probability numeric(5,4) not null default 0.5 check (baseline_probability between 0 and 1),
  forecast_horizon_days int not null check (forecast_horizon_days > 0),
  target_due_date date not null,
  created_at timestamptz not null default now(),
  locked_at timestamptz not null default now(),
  integrity_hash text not null,
  model_version text not null,
  evidence_snapshot text not null,
  assumptions jsonb not null default '[]'::jsonb,
  uncertainty_factors jsonb not null default '[]'::jsonb,
  scenarios jsonb not null default '[]'::jsonb,
  verification_method text not null
);
create index if not exists idx_predictions_user on public.predictions(user_id);
create index if not exists idx_predictions_due on public.predictions(target_due_date);

create table if not exists public.prediction_outcomes (
  outcome_id uuid primary key default gen_random_uuid(),
  prediction_id uuid not null unique references public.predictions(prediction_id) on delete restrict,
  status text not null check (status in ('SUCCEEDED', 'FAILED', 'INSUFFICIENT_DATA')),
  observed_result text not null,
  outcome_verified_at timestamptz not null default now(),
  verification_method text not null,
  verifier_note text
);

create table if not exists public.accuracy_metrics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.users(id) on delete cascade,
  group_dimension text not null,
  group_value text not null,
  sample_size int not null,
  brier_score numeric(6,4),
  log_loss numeric(6,4),
  ece numeric(6,4),
  computed_at timestamptz not null default now()
);

create table if not exists public.user_consents (
  user_id uuid primary key references public.users(id) on delete cascade,
  store_birth_data boolean not null default true,
  store_assessment_data boolean not null default true,
  personal_intelligence_memory boolean not null default true,
  ai_council_processing boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  summary text not null,
  created_at timestamptz not null default now()
);
create index if not exists idx_audit_logs_user on public.audit_logs(user_id);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.subscription_plans (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  price_cents int not null,
  currency text not null default 'USD',
  limits jsonb not null default '{}'::jsonb
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  plan_id uuid references public.subscription_plans(id),
  amount_cents int not null,
  currency text not null default 'USD',
  status text not null check (status in ('PENDING', 'SUCCEEDED', 'FAILED', 'REFUNDED')),
  provider_ref text,
  created_at timestamptz not null default now()
);

-- Enable Row Level Security (prevent cross-user access)
alter table public.users enable row level security;
alter table public.user_profiles enable row level security;
alter table public.birth_profiles enable row level security;
alter table public.assessment_answers enable row level security;
alter table public.symbolic_readings enable row level security;
alter table public.psychological_reports enable row level security;
alter table public.agent_sessions enable row level security;
alter table public.predictions enable row level security;
alter table public.prediction_outcomes enable row level security;
alter table public.user_consents enable row level security;
alter table public.audit_logs enable row level security;
alter table public.notifications enable row level security;

-- Owner-only policies using Supabase auth.uid()
create policy "own_user_row" on public.users for select using (auth.uid() = id);
create policy "own_birth_profiles" on public.birth_profiles for all using (auth.uid() = user_id);
create policy "own_predictions_select" on public.predictions for select using (auth.uid() = user_id);
create policy "own_predictions_insert" on public.predictions for insert with check (auth.uid() = user_id);
-- Intentionally NO UPDATE/DELETE policy on public.predictions (immutable ledger).
create policy "own_outcomes_select" on public.prediction_outcomes for select
  using (exists (select 1 from public.predictions p where p.prediction_id = prediction_id and p.user_id = auth.uid()));
create policy "own_audit_logs" on public.audit_logs for select using (auth.uid() = user_id);
create policy "own_agent_sessions" on public.agent_sessions for all using (auth.uid() = user_id);
