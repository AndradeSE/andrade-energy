-- Expo accepts a push and hands it to FCM/APNs later; the outcome is only in its receipts.
-- Each accepted ticket is kept here until its receipt is checked (Expo keeps receipts ~24h).
create table if not exists public.push_recibos (
  ticket_id text primary key,
  notificacao_id uuid references public.notificacoes_app(id) on delete cascade,
  token text not null,
  enviado_em timestamptz not null default now(),
  verificado_em timestamptz,
  status text check (status in ('ok', 'error', 'sem_recibo')),
  erro text
);
create index if not exists push_recibos_pendentes on public.push_recibos (enviado_em) where verificado_em is null;
alter table public.push_recibos enable row level security;
revoke all on table public.push_recibos from public, anon, authenticated;
grant all on table public.push_recibos to service_role;
