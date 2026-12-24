-- ============================================================================
--  RACHA · GESTOR Y DIARIO DE TRADING
--  Esquema de Supabase (PostgreSQL + Auth + Storage)
-- ============================================================================
--  Cómo usarlo:
--    1. Abre tu proyecto en Supabase → SQL Editor → New query.
--    2. Pega este archivo completo y pulsa «Run».
--    3. Crea tu usuario en Authentication → Users → Add user
--       (marca «Auto Confirm User») o regístrate si tienes habilitado el signup.
--
--  Qué crea:
--    · portfolios, assets, portfolio_assets y trades (con RLS activado).
--    · Un aislamiento estricto por usuario en portfolios, portfolio_assets y
--      trades. El catálogo de activos es compartido: cualquier usuario
--      autenticado puede leerlo, crearlo y editar sus reglas (RR, jornada y
--      orden intradía). Las bajas siguen reservadas a SQL Editor/service_role.
--    · Un bucket privado de Storage («trade-images») con carpetas por usuario.
--    · Un portafolio «Cuenta Principal» por cada usuario existente y para cada
--      usuario nuevo, vinculado a XAUUSD, JP225, HK50 y UK100.
--    · CERO operaciones: la tabla trades nace vacía, sin backtests ni demo.
--
--  El script es idempotente: puedes volver a ejecutarlo sin duplicar filas ni
--  sobrescribir los datos que ya tengas.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
--  1. TABLAS
-- ----------------------------------------------------------------------------

create table if not exists public.portfolios (
  id                    uuid primary key default gen_random_uuid(),
  user_id               uuid not null default auth.uid()
                          references auth.users (id) on delete cascade,
  nombre                text not null
                          check (char_length(btrim(nombre)) between 1 and 80),
  capital_base          numeric(14, 2) not null default 1000
                          check (capital_base > 0),
  riesgo_por_operacion  numeric(6, 5) not null default 0.01
                          check (riesgo_por_operacion > 0 and riesgo_por_operacion <= 1),
  interes_compuesto     boolean not null default true,
  moneda                text not null default 'USD'
                          check (moneda ~ '^[A-Z]{3}$'),
  max_daily_dd_pct      numeric(5, 2)
                          check (max_daily_dd_pct is null or (max_daily_dd_pct > 0 and max_daily_dd_pct <= 100)),
  max_total_dd_pct      numeric(5, 2)
                          check (max_total_dd_pct is null or (max_total_dd_pct > 0 and max_total_dd_pct <= 100)),
  tipo_dd_total         text not null default 'estatico'
                          check (tipo_dd_total in ('estatico', 'trailing')),
  created_at            timestamptz not null default now(),
  constraint portfolios_user_nombre_key unique (user_id, nombre)
);

comment on table  public.portfolios is 'Cuentas / portafolios de trading. Cada fila pertenece a un único usuario.';
comment on column public.portfolios.riesgo_por_operacion is 'Fracción del capital arriesgada por operación: 0.01 = 1 %.';
comment on column public.portfolios.max_daily_dd_pct is 'Porcentaje de drawdown diario máximo permitido. NULL = sin límite definido.';
comment on column public.portfolios.max_total_dd_pct is 'Porcentaje de drawdown total máximo permitido. NULL = sin límite definido.';
comment on column public.portfolios.tipo_dd_total is 'estatico = sobre el capital base; trailing = sobre el máximo histórico.';

create table if not exists public.assets (
  id                 serial primary key,
  simbolo            text not null unique
                       check (simbolo = upper(btrim(simbolo)) and char_length(simbolo) between 1 and 20),
  rr_objetivo        numeric(8, 3) not null
                       check (rr_objetivo > 0),
  desplazamiento_dia integer not null default 0
                       check (desplazamiento_dia in (0, 1)),
  orden_intradia     integer not null default 0
);

comment on table  public.assets is 'Catálogo global de instrumentos. Solo lectura para usuarios autenticados.';
comment on column public.assets.rr_objetivo is 'Relación riesgo/beneficio objetivo: 0.5 = 1:0.5, 2.0 = 1:2.';
comment on column public.assets.desplazamiento_dia is '0 = la operación cuenta para el mismo día calendario; 1 = cuenta para el día siguiente.';
comment on column public.assets.orden_intradia is 'Orden de los activos dentro de una misma fecha operativa (para calcular rachas).';

create table if not exists public.portfolio_assets (
  id                    serial primary key,
  portfolio_id          uuid not null references public.portfolios (id) on delete cascade,
  asset_id              integer not null references public.assets (id) on delete cascade,
  activo_en_simulacion  boolean not null default true,
  constraint portfolio_assets_portfolio_asset_key unique (portfolio_id, asset_id)
);

comment on table public.portfolio_assets is 'Activos vinculados a cada portafolio y si participan en la simulación.';

create table if not exists public.trades (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null default auth.uid()
                       references auth.users (id) on delete cascade,
  portfolio_id       uuid not null references public.portfolios (id) on delete cascade,
  asset_id           integer not null references public.assets (id) on delete restrict,
  fecha_operativa    date not null,
  resultado_r        numeric(12, 4) not null,
  rr_planificado     numeric(8, 3) not null
                       check (rr_planificado > 0),
  etiqueta_ejecucion text
                       check (etiqueta_ejecucion is null or char_length(etiqueta_ejecucion) <= 80),
  notas              text,
  imagen_url         text
                       check (imagen_url is null or imagen_url ~* '^https?://'),
  created_at         timestamptz not null default now()
);

comment on table  public.trades is 'Diario de operaciones reales. Nace vacío: no se insertan datos de backtest ni demo.';
comment on column public.trades.resultado_r is 'Resultado en múltiplos de R: positivo = ganancia, negativo = pérdida, 0 = breakeven.';
comment on column public.trades.imagen_url is 'URL de la captura. Se recomienda una URL firmada o pública del bucket privado trade-images.';

create index if not exists portfolios_user_id_idx
  on public.portfolios (user_id);

create index if not exists portfolio_assets_asset_id_idx
  on public.portfolio_assets (asset_id);

create index if not exists trades_portfolio_fecha_idx
  on public.trades (portfolio_id, fecha_operativa desc);

create index if not exists trades_asset_id_idx
  on public.trades (asset_id);

create index if not exists trades_user_id_idx
  on public.trades (user_id);

-- ----------------------------------------------------------------------------
--  2. ROW LEVEL SECURITY
-- ----------------------------------------------------------------------------

alter table public.portfolios      enable row level security;
alter table public.assets          enable row level security;
alter table public.portfolio_assets enable row level security;
alter table public.trades          enable row level security;

-- 2.1 portfolios · cada usuario solo ve y gestiona sus propios portafolios.
drop policy if exists "portfolios_select_own" on public.portfolios;
create policy "portfolios_select_own"
  on public.portfolios for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "portfolios_insert_own" on public.portfolios;
create policy "portfolios_insert_own"
  on public.portfolios for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "portfolios_update_own" on public.portfolios;
create policy "portfolios_update_own"
  on public.portfolios for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "portfolios_delete_own" on public.portfolios;
create policy "portfolios_delete_own"
  on public.portfolios for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- 2.2 assets · catálogo compartido. Los usuarios autenticados pueden leer,
--     crear y editar activos desde la app. No hay política DELETE para
--     authenticated: borrar un activo sigue siendo una operación administrativa
--     (SQL Editor o service_role), porque los trades usan ON DELETE RESTRICT.
drop policy if exists "assets_select_authenticated" on public.assets;
create policy "assets_select_authenticated"
  on public.assets for select
  to authenticated
  using (true);

drop policy if exists "assets_insert_authenticated" on public.assets;
create policy "assets_insert_authenticated"
  on public.assets for insert
  to authenticated
  with check (true);

drop policy if exists "assets_update_authenticated" on public.assets;
create policy "assets_update_authenticated"
  on public.assets for update
  to authenticated
  using (true)
  with check (true);

-- 2.3 portfolio_assets · acceso heredado del portafolio padre.
drop policy if exists "portfolio_assets_select_own" on public.portfolio_assets;
create policy "portfolio_assets_select_own"
  on public.portfolio_assets for select
  to authenticated
  using (
    exists (
      select 1
      from public.portfolios p
      where p.id = portfolio_assets.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "portfolio_assets_insert_own" on public.portfolio_assets;
create policy "portfolio_assets_insert_own"
  on public.portfolio_assets for insert
  to authenticated
  with check (
    exists (
      select 1
      from public.portfolios p
      where p.id = portfolio_assets.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "portfolio_assets_update_own" on public.portfolio_assets;
create policy "portfolio_assets_update_own"
  on public.portfolio_assets for update
  to authenticated
  using (
    exists (
      select 1
      from public.portfolios p
      where p.id = portfolio_assets.portfolio_id
        and p.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1
      from public.portfolios p
      where p.id = portfolio_assets.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "portfolio_assets_delete_own" on public.portfolio_assets;
create policy "portfolio_assets_delete_own"
  on public.portfolio_assets for delete
  to authenticated
  using (
    exists (
      select 1
      from public.portfolios p
      where p.id = portfolio_assets.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

-- 2.4 trades · solo el propietario, y el portafolio debe ser también suyo.
drop policy if exists "trades_select_own" on public.trades;
create policy "trades_select_own"
  on public.trades for select
  to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "trades_insert_own" on public.trades;
create policy "trades_insert_own"
  on public.trades for insert
  to authenticated
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.portfolios p
      where p.id = trades.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "trades_update_own" on public.trades;
create policy "trades_update_own"
  on public.trades for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and exists (
      select 1
      from public.portfolios p
      where p.id = trades.portfolio_id
        and p.user_id = (select auth.uid())
    )
  );

drop policy if exists "trades_delete_own" on public.trades;
create policy "trades_delete_own"
  on public.trades for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- ----------------------------------------------------------------------------
--  3. DATOS INICIALES · catálogo base
-- ----------------------------------------------------------------------------
--  orden_intradia: 1 XAUUSD · 2 JP225 · 3 HK50 · 4 UK100.
--  UK100 cuenta para el mismo día (0); los otros tres para el día siguiente (1).

insert into public.assets (simbolo, rr_objetivo, desplazamiento_dia, orden_intradia)
values
  ('XAUUSD', 0.5, 1, 1),
  ('JP225',  0.5, 1, 2),
  ('HK50',   0.5, 1, 3),
  ('UK100',  0.5, 0, 4)
on conflict (simbolo) do nothing;

-- ----------------------------------------------------------------------------
--  4. ALTA DE USUARIOS · «Cuenta Principal» automática
-- ----------------------------------------------------------------------------

create or replace function public.bootstrap_default_portfolio(p_user_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_portfolio_id uuid;
begin
  if p_user_id is null then
    raise exception 'p_user_id no puede ser nulo';
  end if;

  -- Solo crea el portafolio si de verdad es nuevo. Si ya existe, no vuelve a
  -- vincular activos que el usuario hubiese quitado a propósito.
  insert into public.portfolios (
    user_id, nombre, capital_base, riesgo_por_operacion,
    interes_compuesto, moneda, max_daily_dd_pct, max_total_dd_pct, tipo_dd_total
  )
  values (
    p_user_id, 'Cuenta Principal', 1000, 0.01,
    true, 'USD', null, null, 'estatico'
  )
  on conflict (user_id, nombre) do nothing
  returning id into v_portfolio_id;

  if v_portfolio_id is null then
    return null;
  end if;

  insert into public.portfolio_assets (portfolio_id, asset_id, activo_en_simulacion)
  select v_portfolio_id, a.id, true
  from public.assets a
  where a.simbolo in ('XAUUSD', 'JP225', 'HK50', 'UK100')
  on conflict (portfolio_id, asset_id) do nothing;

  return v_portfolio_id;
end;
$$;

comment on function public.bootstrap_default_portfolio(uuid) is
  'Crea la Cuenta Principal (1000 USD, riesgo 1 %) y la vincula a los 4 activos base. Uso interno.';

revoke all on function public.bootstrap_default_portfolio(uuid) from public, anon, authenticated;
grant execute on function public.bootstrap_default_portfolio(uuid) to service_role;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.bootstrap_default_portfolio(new.id);
  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- Portafolio por defecto para los usuarios que ya existan antes de ejecutar
-- este script. Los usuarios nuevos lo reciben mediante el trigger anterior.
do $$
declare
  v_user record;
begin
  for v_user in select id from auth.users loop
    if not exists (
      select 1 from public.portfolios p where p.user_id = v_user.id
    ) then
      perform public.bootstrap_default_portfolio(v_user.id);
    end if;
  end loop;
end;
$$;

-- ----------------------------------------------------------------------------
--  5. PERMISOS DE TABLA (defensa en profundidad junto a RLS)
-- ----------------------------------------------------------------------------

revoke all on table public.portfolios, public.assets, public.portfolio_assets, public.trades from anon;

-- assets: lectura + alta + edición para usuarios autenticados (sin DELETE).
revoke all on table public.assets from authenticated;
grant select, insert, update on table public.assets to authenticated;

grant select, insert, update, delete
  on table public.portfolios, public.portfolio_assets, public.trades
  to authenticated;

revoke all on sequence public.assets_id_seq from anon;
grant usage, select on sequence public.assets_id_seq to authenticated;
grant usage, select on sequence public.portfolio_assets_id_seq to authenticated;

grant all privileges
  on table public.portfolios, public.assets, public.portfolio_assets, public.trades
  to service_role;
grant all privileges
  on sequence public.assets_id_seq, public.portfolio_assets_id_seq
  to service_role;

-- ----------------------------------------------------------------------------
--  6. STORAGE · capturas de operaciones (bucket privado)
-- ----------------------------------------------------------------------------
--  Convención de ruta:  {user_id}/{trade_id}/{archivo}
--  Solo el dueño de la primera carpeta puede leer, subir, cambiar o borrar.
--  Límite: 5 MB · JPEG, PNG o WebP. El bucket NO es público.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'trade-images',
  'trade-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "racha_trade_images_select_own" on storage.objects;
create policy "racha_trade_images_select_own"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'trade-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "racha_trade_images_insert_own" on storage.objects;
create policy "racha_trade_images_insert_own"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'trade-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "racha_trade_images_update_own" on storage.objects;
create policy "racha_trade_images_update_own"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'trade-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  )
  with check (
    bucket_id = 'trade-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

drop policy if exists "racha_trade_images_delete_own" on storage.objects;
create policy "racha_trade_images_delete_own"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'trade-images'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

commit;

-- Fuerza a PostgREST (la API REST de Supabase) a recargar la caché del esquema
-- para que las tablas nuevas estén disponibles de inmediato.
notify pgrst, 'reload schema';

-- ============================================================================
--  VERIFICACIÓN RÁPIDA (opcional, ejecuta después del commit)
-- ============================================================================
--  select relname, relrowsecurity
--    from pg_class
--   where relname in ('portfolios', 'assets', 'portfolio_assets', 'trades');
--
--  select simbolo, rr_objetivo, desplazamiento_dia, orden_intradia
--    from public.assets order by orden_intradia;
--
--  select count(*) as operaciones from public.trades; -- debe ser 0
-- ============================================================================
