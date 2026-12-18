-- Funil de análise de execução da Musculação Online
-- Rodar uma vez no SQL Editor do projeto Supabase separado do funil.
-- O site só consegue INSERIR. Ninguém lê os leads com a chave pública.

create table if not exists public.leads (
  id          uuid primary key,
  created_at  timestamptz not null default now(),
  nome        text not null check (char_length(nome) between 2 and 80),
  whatsapp    text not null check (whatsapp ~ '^[0-9]{10,13}$'),
  exercicio   text not null check (char_length(exercicio) <= 40),
  altura_cm   int check (altura_cm between 100 and 250),
  origem      jsonb not null default '{}'::jsonb
);

create table if not exists public.analises (
  id                bigint generated always as identity primary key,
  created_at        timestamptz not null default now(),
  lead_id           uuid not null references public.leads(id) on delete cascade,
  exercicio         text not null check (char_length(exercicio) <= 40),
  repeticoes        int,
  nota              int check (nota between 0 and 100),
  descida_media_s   numeric,
  subida_media_s    numeric,
  velocidade_media  numeric,
  queda_velocidade  numeric,
  erro_principal    text check (char_length(erro_principal) <= 80),
  detalhes          jsonb
);

create index if not exists analises_lead_idx on public.analises(lead_id);

alter table public.leads    enable row level security;
alter table public.analises enable row level security;

-- a chave pública (anon) só insere; não lê, não altera, não apaga
revoke all on public.leads, public.analises from anon, authenticated;
grant insert on public.leads, public.analises to anon;
grant usage on sequence public.analises_id_seq to anon;

drop policy if exists leads_insert on public.leads;
create policy leads_insert on public.leads for insert to anon with check (true);
drop policy if exists analises_insert on public.analises;
create policy analises_insert on public.analises for insert to anon with check (true);

-- visão para a equipe comercial (lida só pelo painel do Supabase ou pela chave service_role)
create or replace view public.leads_com_nota with (security_invoker = true) as
select l.created_at, l.nome, l.whatsapp, coalesce(a.exercicio, l.exercicio) as exercicio,
       a.nota, a.repeticoes, a.erro_principal, a.queda_velocidade,
       l.origem->>'utm_source' as utm_source, l.origem->>'utm_campaign' as utm_campaign, l.id as lead_id
from public.leads l
left join lateral (
  select * from public.analises a where a.lead_id = l.id order by a.created_at desc limit 1
) a on true
order by l.created_at desc;

revoke all on public.leads_com_nota from anon, authenticated;
