-- =====================================================================
--  Bodega Lago Sofía · Base de datos en Supabase
--  Pegar completo en Supabase → SQL Editor → New query → Run
-- =====================================================================

-- 1) Personal con acceso a Aprobar / Compras / Inventario / Reporte
create table if not exists public.staff (
  email  text primary key,
  nombre text not null
);
insert into public.staff (email, nombre) values
  ('jose.vargas@lagosofia.cl',  'Jose Vargas'),
  ('diego.aguila@lagosofia.cl', 'Diego Aguila'),
  ('marcela.yanez@lagosofia.cl','Marcela Yañez')
on conflict (email) do update set nombre = excluded.nombre;

-- 2) Documentos de la app (pedidos, compras, stock, descartes)
create table if not exists public.docs (
  col        text        not null,
  id         text        not null,
  data       jsonb       not null default '{}'::jsonb,
  version    integer     not null default 1,
  updated_at timestamptz not null default now(),
  primary key (col, id)
);
create index if not exists docs_col_idx on public.docs (col);

-- Nombres visibles de quien aprueba/entrega
create table if not exists public.perfiles (
  id     uuid primary key,
  nombre text not null
);

-- ¿La persona conectada es del personal?
create or replace function public.es_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.staff
                 where lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;

-- Versión y fecha automáticas
create or replace function public.docs_touch() returns trigger
language plpgsql as $$
begin
  if tg_op = 'UPDATE' then new.version := old.version + 1; end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists docs_touch on public.docs;
create trigger docs_touch before insert or update on public.docs
  for each row execute function public.docs_touch();

-- 3) Reglas de acceso
alter table public.docs     enable row level security;
alter table public.staff    enable row level security;
alter table public.perfiles enable row level security;

drop policy if exists docs_leer       on public.docs;
drop policy if exists docs_pedir      on public.docs;
drop policy if exists docs_staff_ins  on public.docs;
drop policy if exists docs_staff_upd  on public.docs;
drop policy if exists docs_staff_del  on public.docs;

-- Todos pueden ver (catálogo con stock, sus pedidos)
create policy docs_leer on public.docs for select using (true);

-- Cualquiera (sin login) puede CREAR un pedido o una solicitud de compra nueva
create policy docs_pedir on public.docs for insert with check (
  (col = 'pedidos' and data ->> 'estado' = 'pendiente')
  or (col = 'compras' and data ->> 'estado' = 'por_comprar'
      and coalesce(data ->> 'tipo', '') <> 'reposicion')
);

-- Solo el personal aprueba, compra, ajusta stock, etc.
create policy docs_staff_ins on public.docs for insert with check (public.es_staff());
create policy docs_staff_upd on public.docs for update using (public.es_staff()) with check (public.es_staff());
create policy docs_staff_del on public.docs for delete using (public.es_staff());

drop policy if exists staff_leer on public.staff;
create policy staff_leer on public.staff for select using (true);

drop policy if exists perfiles_leer on public.perfiles;
drop policy if exists perfiles_propio on public.perfiles;
create policy perfiles_leer on public.perfiles for select using (true);
create policy perfiles_propio on public.perfiles for all
  using (id = auth.uid()) with check (id = auth.uid());

-- 4) Mezclar campos en un documento (lo usa "update" de la app)
create or replace function public.doc_merge(p_col text, p_id text, p_patch jsonb)
returns void language plpgsql security invoker as $$
begin
  update public.docs set data = data || p_patch where col = p_col and id = p_id;
  if not found then raise exception 'not_found'; end if;
end $$;

-- 5) Tiempo real
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;
