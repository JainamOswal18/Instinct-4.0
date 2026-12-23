/**
 * The whole database, safe to run again. It lives in its own `nexus` schema.
 * Row-level security is on with no policies, so only this API can read it.
 */
const TABLES: Record<string, string> = {
  organisations: `id uuid primary key default gen_random_uuid(), name text not null, phone text, created_at timestamptz not null default now()`,
  users: `id uuid primary key default gen_random_uuid(), org_id uuid references nexus.organisations,
    role text not null check (role in ('CUSTOMER','ENGINEER','OPERATIONS','ADMIN')), name text not null, email text not null unique, phone text,
    password_hash text not null, language text not null default 'English', prefs jsonb not null default '{}', created_at timestamptz not null default now()`,
  sessions: `token_hash text primary key, user_id uuid not null references nexus.users on delete cascade, expires_at timestamptz not null`,
  sites: `id uuid primary key default gen_random_uuid(), org_id uuid not null references nexus.organisations, customer_id uuid not null references nexus.users,
    status text not null default 'ESTIMATED', address text not null, pin text not null, monthly_units integer not null, services jsonb not null,
    battery_kwh integer not null default 0, lock_in_months integer not null, profile jsonb not null, estimate jsonb,
    visit_day text not null, visit_slot text not null, identity jsonb, live_at timestamptz, created_at timestamptz not null default now()`,
  status_history: `id bigserial primary key, site_id uuid not null references nexus.sites on delete cascade, from_status text, to_status text not null,
    by_user uuid references nexus.users, note text, at timestamptz not null default now()`,
  photos: `id uuid primary key default gen_random_uuid(), site_id uuid not null references nexus.sites on delete cascade, kind text not null,
    mime text not null, data bytea not null, by_user uuid references nexus.users, at timestamptz not null default now()`,
  visits: `id uuid primary key default gen_random_uuid(), site_id uuid not null references nexus.sites on delete cascade,
    kind text not null check (kind in ('survey','install','service')), engineer_id uuid not null references nexus.users, day text not null, slot text not null,
    confirmed boolean not null default false, status text not null default 'booked' check (status in ('booked','done','cancelled')),
    data jsonb not null default '{}', completed_at timestamptz, created_at timestamptz not null default now()`,
  materials: `sku text primary key, label text not null, unit_cost double precision not null, useful_life_years double precision, updated_at timestamptz not null default now()`,
  material_prices: `id bigserial primary key, sku text not null references nexus.materials on delete cascade, unit_cost double precision not null,
    by_user uuid references nexus.users, at timestamptz not null default now()`,
  policies: `id bigserial primary key, policy jsonb not null, by_user uuid references nexus.users, at timestamptz not null default now()`,
  plans: `id uuid primary key default gen_random_uuid(), site_id uuid not null references nexus.sites on delete cascade,
    status text not null default 'draft' check (status in ('draft','sent','accepted','replaced')), items jsonb not null, policy jsonb not null, quotes jsonb not null,
    system_kw double precision not null, battery_kwh integer not null, battery_reserve double precision not null, subsidy double precision not null,
    lock_in_months integer not null, bill_before integer not null, bill_after integer not null, promised_units integer not null, message text not null default '',
    by_user uuid references nexus.users, sent_at timestamptz, updated_at timestamptz not null default now()`,
  contracts: `id uuid primary key default gen_random_uuid(), site_id uuid not null unique references nexus.sites on delete cascade, plan_id uuid not null references nexus.plans,
    lock_in_months integer not null, base_fee integer not null, gst integer not null, monthly_fee integer not null, signed_name text not null,
    signed_at timestamptz not null, starts_at timestamptz, ended_at timestamptz`,
  invoices: `id uuid primary key default gen_random_uuid(), contract_id uuid not null references nexus.contracts on delete cascade, number integer not null,
    lines jsonb not null, total integer not null, period_start timestamptz, period_end timestamptz, issued_at timestamptz not null, due_at timestamptz not null,
    paid_at timestamptz, method text, unique (contract_id, number)`,
  payments: `id uuid primary key default gen_random_uuid(), invoice_id uuid not null references nexus.invoices on delete cascade, amount integer not null, method text not null,
    status text not null default 'created' check (status in ('created','paid','failed')), created_at timestamptz not null default now()`,
  faults: `id uuid primary key default gen_random_uuid(), site_id uuid not null references nexus.sites on delete cascade, kind text not null, starts_at timestamptz not null, ends_at timestamptz`,
  tickets: `id uuid primary key default gen_random_uuid(), site_id uuid not null references nexus.sites on delete cascade, kind text not null, title text not null,
    status text not null default 'Open', automatic boolean not null default false, created_at timestamptz not null default now(), updated_at timestamptz not null default now()`,
  ticket_messages: `id bigserial primary key, ticket_id uuid not null references nexus.tickets on delete cascade, by_user uuid references nexus.users, body text not null, at timestamptz not null default now()`,
  notifications: `id bigserial primary key, user_id uuid not null references nexus.users on delete cascade, title text not null, body text not null, link text, read boolean not null default false, at timestamptz not null default now()`,
};

const INDEXES = [
  'sites (customer_id)', 'sites (org_id, status)', 'visits (engineer_id, status)', 'visits (site_id)', 'photos (site_id)', 'plans (site_id)',
  'status_history (site_id)', 'faults (site_id)', 'tickets (site_id)', 'ticket_messages (ticket_id)', 'notifications (user_id, read)', 'sessions (user_id)',
];

export const TABLE_NAMES = Object.keys(TABLES);
export const SCHEMA_SQL = [
  'create schema if not exists nexus',
  ...Object.entries(TABLES).flatMap(([name, columns]) => [
    `create table if not exists nexus.${name} (${columns})`,
    `alter table nexus.${name} enable row level security`,
  ]),
  ...INDEXES.map((i) => `create index if not exists ${i.replace(/[^a-z_]+/g, '_').replace(/_$/, '')}_idx on nexus.${i}`),
  // A fault or problem can only be open once per site, even if two screens notice it together.
  'create unique index if not exists one_automatic_ticket on nexus.tickets (site_id) where automatic and status <> \'Fixed\'',
  'create unique index if not exists one_open_fault on nexus.faults (site_id) where ends_at is null',
].join(';\n');
