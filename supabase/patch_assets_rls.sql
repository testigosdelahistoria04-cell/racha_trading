-- ============================================================================
--  RACHA · Fase 2 · Parche rápido para permitir crear y editar activos
-- ============================================================================
--  Ejecuta este bloque en Supabase → SQL Editor si ya tenías el esquema de la
--  Fase 1 aplicado. También está integrado en schema_supabase.sql.
--
--  Resultado:
--    · authenticated puede INSERT y UPDATE en public.assets (SELECT ya podía).
--    · Se concede el uso de la secuencia del id serial para poder insertar.
--    · NO se crea política DELETE: borrar activos sigue siendo administrativo.
--
--  Nota: assets es un catálogo compartido. Cualquier usuario autenticado puede
--  editar cualquier activo del catálogo (no hay columna de propietario).
-- ============================================================================

begin;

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

revoke all on table public.assets from authenticated;
grant select, insert, update on table public.assets to authenticated;
grant usage, select on sequence public.assets_id_seq to authenticated;

commit;

notify pgrst, 'reload schema';

-- Verificación opcional:
--   select policyname, cmd from pg_policies
--    where schemaname = 'public' and tablename = 'assets'
--    order by policyname;
--   -- Esperado: assets_insert_authenticated (INSERT),
--   --           assets_select_authenticated (SELECT),
--   --           assets_update_authenticated (UPDATE).
