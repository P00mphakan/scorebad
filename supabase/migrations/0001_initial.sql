-- BTMS initial schema. Review and run in Supabase SQL Editor.
create extension if not exists pgcrypto;

create table public.tournaments (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  season text,
  status text not null default 'draft' check (status in ('draft','published','completed','archived')),
  starts_at timestamptz,
  ends_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  short_name text not null,
  logo_url text,
  unique (tournament_id, short_name)
);

create table public.organization_aliases (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  alias text not null,
  unique (organization_id, alias)
);

create table public.athletes (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid references public.organizations(id),
  full_name text not null,
  display_name text,
  created_at timestamptz not null default now()
);

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  name text not null,
  competition_type text not null check (competition_type in ('mens_doubles','womens_doubles','mixed_doubles','team')),
  scoring_rule jsonb not null default '{"first_half_target":15,"match_target":30,"change_ends_at":15}'::jsonb
);

create table public.teams (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  category_id uuid not null references public.categories(id) on delete cascade,
  organization_id uuid not null references public.organizations(id),
  display_name text not null,
  seed integer,
  logo_override_url text
);

create table public.team_members (
  id uuid primary key default gen_random_uuid(),
  team_id uuid not null references public.teams(id) on delete cascade,
  athlete_id uuid not null references public.athletes(id),
  pair_number integer,
  unique (team_id, athlete_id)
);

create table public.courts (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  court_number integer not null,
  court_name text not null,
  unique (tournament_id, court_number)
);

create table public.matches (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  round_number integer not null,
  match_number integer not null,
  team_a_id uuid references public.teams(id),
  team_b_id uuid references public.teams(id),
  winner_team_id uuid references public.teams(id),
  next_match_id uuid references public.matches(id),
  next_match_slot text check (next_match_slot in ('a','b')),
  court_id uuid references public.courts(id),
  scheduled_at timestamptz,
  status text not null default 'pending' check (status in ('pending','ready','live','finished','walkover','retired','disqualified','cancelled')),
  version integer not null default 0,
  completed_at timestamptz,
  unique (tournament_id, category_id, round_number, match_number)
);

create table public.match_games (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id) on delete cascade,
  game_number integer not null,
  half1_a integer not null default 0,
  half1_b integer not null default 0,
  half2_a integer not null default 0,
  half2_b integer not null default 0,
  total_a integer generated always as (half1_a + half2_a) stored,
  total_b integer generated always as (half1_b + half2_b) stored,
  winner_team_id uuid references public.teams(id),
  unique (match_id, game_number)
);

create table public.score_events (
  id uuid primary key default gen_random_uuid(),
  match_id uuid not null references public.matches(id),
  game_id uuid references public.match_games(id),
  actor_user_id uuid,
  event_type text not null check (event_type in ('point_added','point_removed','undo','correction','game_finished','match_finished')),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table public.team_ties (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  category_id uuid not null references public.categories(id),
  team_a_id uuid not null references public.teams(id),
  team_b_id uuid not null references public.teams(id),
  winner_team_id uuid references public.teams(id),
  decision_method text not null default 'aggregate' check (decision_method in ('aggregate','pair_wins','both')),
  status text not null default 'pending'
);

create table public.team_tie_matches (
  id uuid primary key default gen_random_uuid(),
  team_tie_id uuid not null references public.team_ties(id) on delete cascade,
  pair_number integer not null check (pair_number between 1 and 3),
  match_id uuid not null references public.matches(id),
  unique (team_tie_id, pair_number)
);

create table public.user_tournament_roles (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('super_admin','tournament_admin','referee','viewer')),
  court_id uuid references public.courts(id),
  unique (tournament_id, user_id, role, court_id)
);

create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.tournaments(id) on delete cascade,
  file_name text not null,
  file_type text not null,
  status text not null default 'uploaded',
  preview_data jsonb,
  created_at timestamptz not null default now()
);

create table public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid references public.tournaments(id),
  actor_user_id uuid,
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_data jsonb,
  after_data jsonb,
  reason text,
  created_at timestamptz not null default now()
);

create index matches_tournament_status_idx on public.matches(tournament_id, status);
create index matches_category_round_idx on public.matches(category_id, round_number, match_number);
create index athletes_name_idx on public.athletes using gin (to_tsvector('simple', full_name));

-- Enable RLS. Add role-aware policies before production use.
alter table public.tournaments enable row level security;
alter table public.organizations enable row level security;
alter table public.organization_aliases enable row level security;
alter table public.athletes enable row level security;
alter table public.categories enable row level security;
alter table public.teams enable row level security;
alter table public.team_members enable row level security;
alter table public.courts enable row level security;
alter table public.matches enable row level security;
alter table public.match_games enable row level security;
alter table public.score_events enable row level security;
alter table public.team_ties enable row level security;
alter table public.team_tie_matches enable row level security;
alter table public.user_tournament_roles enable row level security;
alter table public.import_jobs enable row level security;
alter table public.audit_logs enable row level security;

-- Public read policies for published tournament data.
create policy "public read published tournaments" on public.tournaments
for select using (status = 'published' or status = 'completed');
create policy "public read organizations" on public.organizations
for select using (exists (select 1 from public.tournaments t where t.id = tournament_id and t.status in ('published','completed')));
create policy "public read categories" on public.categories
for select using (exists (select 1 from public.tournaments t where t.id = tournament_id and t.status in ('published','completed')));
create policy "public read teams" on public.teams
for select using (exists (select 1 from public.tournaments t where t.id = tournament_id and t.status in ('published','completed')));
create policy "public read matches" on public.matches
for select using (exists (select 1 from public.tournaments t where t.id = tournament_id and t.status in ('published','completed')));
create policy "public read games" on public.match_games
for select using (exists (select 1 from public.matches m join public.tournaments t on t.id=m.tournament_id where m.id=match_id and t.status in ('published','completed')));

-- IMPORTANT: Production write policies must validate user_tournament_roles and referee court assignment.
-- Do not expose service_role keys to browser clients. Prefer security-definer RPCs for score changes
-- and match completion, with transactions, optimistic version checks, and audit logging.
