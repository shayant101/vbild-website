-- Agent office (team portal). Lives in the `scan` schema next to the other portal tables,
-- so the existing vbild_scan role (SCAN_DATABASE_URL) can use it and nothing else can.
-- Safe to run more than once.

create table if not exists scan.office_missions (
  id          text primary key,
  office_id   text not null,
  goal        text not null check (char_length(goal) between 1 and 400),
  kind        text not null,
  status      text not null default 'active' check (status in ('active', 'done', 'cancelled')),
  mode        text not null default 'rehearsal' check (mode in ('rehearsal', 'drafting')),
  created_by  text,
  created_at  timestamptz not null default now(),
  done_at     timestamptz
);
create index if not exists office_missions_office_status on scan.office_missions (office_id, status, created_at desc);

create table if not exists scan.office_tasks (
  id                text primary key,
  mission_id        text not null references scan.office_missions (id) on delete cascade,
  office_id         text not null,
  agent_id          text not null,
  seq               int  not null,
  key               text not null,
  title             text not null,
  status            text not null default 'queued' check (status in ('queued', 'working', 'review', 'approval', 'done', 'cancelled')),
  risk              text not null default 'green' check (risk in ('green', 'amber', 'red')),
  depends_on        text not null default '[]',          -- JSON list of task ids
  duration_ms       int  not null default 8000,
  started_at        timestamptz,
  review_at         timestamptz,
  done_at           timestamptz,
  output            text,
  source            text check (source in ('playbook', 'model')),
  review_note       text,
  feedback          text,
  revisions         int  not null default 0,
  decided_by        text,
  draft_claimed_at  timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index if not exists office_tasks_mission on scan.office_tasks (mission_id);
create index if not exists office_tasks_office_status on scan.office_tasks (office_id, status);

create table if not exists scan.office_events (
  id          bigint generated always as identity primary key,
  office_id   text not null,
  mission_id  text,
  task_id     text,
  from_agent  text not null,
  to_agent    text,
  kind        text not null,
  body        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists office_events_office on scan.office_events (office_id, id desc);

grant select, insert, update, delete on scan.office_missions, scan.office_tasks, scan.office_events to vbild_scan;
