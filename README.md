<div align="center">

<img src="public/icons/icon-192.png" width="88" height="88" alt="Racha" />

# Racha

### Tu diario de trading, en claro.

PWA mobile-first para gestionar y registrar operaciones reales en varias cuentas.
Next.js (App Router) · TypeScript · Tailwind CSS · Recharts · Supabase.

**La base de datos arranca con 0 operaciones: sin backtests, sin datos demo.**

</div>

---

| Panel · escritorio | Análisis · móvil |
| --- | --- |
| ![Panel de Racha en escritorio, con la base vacía](docs/screenshots/panel-desktop.png) | <img src="docs/screenshots/analitica-mobile.png" width="270" alt="Motor estadístico de Racha en móvil" /> |

¿Quieres ver más? [Análisis con datos](docs/screenshots/analitica-desktop.png) · [Análisis completo](docs/screenshots/analitica-completa.png) · [Análisis sin operaciones](docs/screenshots/analitica-vacia.png) · [Activos editables](docs/screenshots/activos-desktop.png) · [Cuentas](docs/screenshots/cuentas-desktop.png) · [Ajustes](docs/screenshots/ajustes-desktop.png) · [Login](docs/screenshots/login-desktop.png)

> Las capturas con datos (Análisis y las de la Fase 3) usan un fixture local de verificación. La base de tu proyecto sigue arrancando con **0 operaciones**.

**Fase 3:** [Registro rápido en móvil](docs/screenshots/fase3-quicktrade-mobile.png) · [Panel móvil con simulador](docs/screenshots/fase3-panel-mobile.png) · [Cuentas gestionables](docs/screenshots/fase3-cuentas-desktop.png) · [Cuentas en móvil](docs/screenshots/fase3-cuentas-mobile.png) · [Respaldo CSV](docs/screenshots/fase3-respaldo-csv.png) · [Curva USD con límite de drawdown total](docs/screenshots/fase3-curva-dd-usd.png) · [Análisis con desktop](docs/screenshots/fase3-analitica-desktop.png)

---

## 1. Qué incluye (Fases 1, 2, 3 + Workspace en cliente)

- Proyecto **Next.js 16** (App Router, `src/`, TypeScript estricto) con **Tailwind CSS 4** y modo oscuro por defecto.
- **PWA instalable**: `manifest.json`, iconos `any` + `maskable` + Apple touch, service worker propio, página offline y prompt de instalación.
- **`schema_supabase.sql`** listo para pegar en el SQL Editor: tablas, restricciones, RLS, Storage, datos iniciales y bootstrap automático de usuarios. Incluye las políticas de escritura de activos de la Fase 2.
- **Autenticación con Supabase Auth** (correo y contraseña) mediante cookies SSR, con proxy de refresco/validación y un WorkspaceProvider que carga los datos una vez en el navegador.
- **Interfaz real y protegida**:
  - `/login` — acceso limpio, con validación, mostrar/ocultar contraseña y mensajes de error en español.
  - `/` — panel general con selector de cuenta, chips del **simulador en vivo**, KPIs y curva filtrados por los activos dentro de la simulación, **Salud de la cuenta**, ADN de la cuenta, activos vinculados y últimas operaciones editables. Incluye el botón destacado **«+ Registrar trade»**.
  - `/historial` — diario completo de la cuenta activa, ordenado de más reciente a más antiguo, con editar y eliminar en cada fila.
  - `/cuentas` — **gestión completa**: crear, editar y eliminar portafolios con confirmación. Capital base, riesgo por operación en %, interés compuesto, moneda, límites de drawdown diario/total, tipo estático/trailing y activos vinculados con checkboxes.
  - `/activos` — **catálogo editable**: alta y edición de activos con R:R objetivo, desplazamiento de jornada y orden intradía (modal accesible, validación y errores de constraints en español).
  - `/analitica` — **motor estadístico completo**: salud de cuenta, edge por operación, curva diaria en R/$ con Sharpe y Sortino, desgloses por día/semana/mes, rachas perdedoras reales vs. esperadas y análisis de día siguiente. Incluye los mismos chips de simulación en vivo.
  - `/ajustes` — sesión, instalación de la PWA, privacidad, cierre de sesión y **Respaldo CSV** de la cuenta activa o de todas las cuentas.
  - **Registro rápido táctil** (desde el botón de cabecera, el botón lateral de escritorio o el FAB móvil): activo limitado a la cuenta activa, fecha operativa automática de Bogotá editable, botones grandes `+R:R objetivo` y `−1R`, resultado libre, etiqueta de ejecución, notas breves; alta, edición y borrado con actualización optimista inmediata en memoria y revalidación en segundo plano.
- Estados de carga vacía honestos y un estado de error claro si falta ejecutar el SQL o Supabase no responde.
- **Navegación 100% cliente:** las seis rutas privadas se prerenderizan como páginas estáticas; un `WorkspaceProvider` carga una sola vez portfolios, activos, vínculos, trades y cuenta activa desde el navegador. Cambiar de pestaña no ejecuta consultas de datos ni RSC con datos; solo se renderiza la vista con el estado ya en memoria.

> **Alcance actual:** además de la Fase 3, la app usa un **WorkspaceProvider** cliente con estado en memoria y mutaciones optimistas. No requiere SQL nuevo: las políticas RLS ya creadas permiten el CRUD del propietario y ahora también protegen las consultas hechas desde el navegador. La subida de capturas a `trade-images`, la importación CSV y el tamaño de posición siguen pendientes; el bucket privado ya está preparado.

---

## 2. Puesta en marcha

### Requisitos

- Node.js **≥ 20.9** (probado con Node 24).
- Un proyecto de **Supabase** (PostgreSQL + Auth + Storage).
- npm.

### Paso a paso

1. **Instala dependencias**

   ```bash
   npm install
   ```

2. **Crea tu proyecto en Supabase** y abre **SQL Editor → New query**.

3. **Ejecuta el esquema**

   Copia el contenido completo de [`schema_supabase.sql`](schema_supabase.sql), pégalo en el editor y pulsa **Run**.
   El script es idempotente: puedes volver a ejecutarlo sin duplicar filas y sin tocar tus operaciones. Es la vía recomendada para actualizar desde la Fase 1.

   Si ya tenías el esquema de la Fase 1 aplicado y solo quieres habilitar la escritura de activos, pega el bloque de [`supabase/patch_assets_rls.sql`](supabase/patch_assets_rls.sql) que aparece en el apartado 3.4.

   Deja creado, entre otras cosas:

   - el bucket privado `trade-images` y sus políticas;
   - los 4 activos base;
   - el trigger que crea **Cuenta Principal** para cada usuario;
   - un portafolio por defecto para los usuarios que ya existan;
   - **0 filas en `trades`**.

4. **Crea tu usuario de acceso**

   En Supabase: **Authentication → Users → Add user → Create new user**.
   Escribe tu correo y contraseña y activa **Auto Confirm User**.

   > La app no tiene pantalla de registro: el acceso es solo para quien tú des de alta en Supabase. Si prefieres habilitar el signup público, cada usuario nuevo recibirá su propia Cuenta Principal gracias al trigger.

5. **Configura las variables de entorno**

   ```powershell
   Copy-Item .env.example .env.local
   ```

   Edita [`.env.example`](.env.example) como referencia y completa `.env.local`:

   | Variable | Dónde encontrarla |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → Data API → Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API Keys → clave `anon` / `publishable` |

   `.env.local` está en `.gitignore`. Usa **solo** la clave pública `anon`/`publishable`; nunca pongas la `service_role` en una variable `NEXT_PUBLIC_*`.

6. **Arranca la app**

   ```bash
   npm run dev
   ```

   Abre `http://localhost:3000`, inicia sesión con el usuario del paso 4 y entra al panel.

7. **Para probar la PWA completa** (service worker e instalación):

   ```bash
   npm run build
   npm run start
   ```

   El service worker solo se registra en producción para no interferir con el hot reload.

---

## 3. Base de datos

El archivo [`schema_supabase.sql`](schema_supabase.sql) es la única fuente de verdad. Está pensado para ejecutarse una vez en un proyecto vacío y también admite re-ejecución.

### 3.1 Tablas

| Tabla | Columnas relevantes | Notas |
| --- | --- | --- |
| `portfolios` | `id uuid PK`, `user_id`, `nombre`, `capital_base numeric(14,2)`, `riesgo_por_operacion numeric(6,5)`, `interes_compuesto boolean`, `moneda text`, `max_daily_dd_pct numeric(5,2)`, `max_total_dd_pct numeric(5,2)`, `tipo_dd_total`, `created_at` | `riesgo_por_operacion` es una **fracción**: `0.01` = 1 %. `tipo_dd_total` ∈ `estatico` \| `trailing`. `UNIQUE (user_id, nombre)`. |
| `assets` | `id serial PK`, `simbolo text UNIQUE`, `rr_objetivo numeric(8,3)`, `desplazamiento_dia integer`, `orden_intradia integer` | Catálogo compartido. `desplazamiento_dia` ∈ `{0, 1}`. `rr_objetivo` > 0. `simbolo` en MAYÚSCULAS, único, de 1 a 20 caracteres. |
| `portfolio_assets` | `id serial PK`, `portfolio_id FK→portfolios`, `asset_id FK→assets`, `activo_en_simulacion boolean` | `UNIQUE (portfolio_id, asset_id)`. Borra en cascada si se elimina la cuenta o el activo. |
| `trades` | `id uuid PK`, `user_id`, `portfolio_id FK→portfolios`, `asset_id FK→assets`, `fecha_operativa date`, `resultado_r numeric(12,4)`, `rr_planificado numeric(8,3)`, `etiqueta_ejecucion`, `notas`, `imagen_url`, `created_at` | `resultado_r` admite negativos, cero y positivos. `rr_planificado` > 0. `asset_id` usa `ON DELETE RESTRICT`. |

Se añadieron dos columnas de propiedad que no estaban en la lista original pero son imprescindibles para aislar datos con RLS:

- `portfolios.user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE`
- `trades.user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE`

`portfolio_assets` no necesita `user_id`: hereda la propiedad de su portafolio.

Restricciones destacadas: `riesgo_por_operacion` entre 0 (exclusivo) y 1; drawdowns nulos o entre 0 y 100; moneda con formato ISO de 3 letras mayúsculas; `imagen_url` nula o URL `http(s)`; etiqueta de hasta 80 caracteres.

### 3.2 Datos iniciales

**Activos (los únicos datos de catálogo que inserta el script):**

| `simbolo` | `rr_objetivo` | `desplazamiento_dia` | `orden_intradia` |
| --- | ---: | ---: | ---: |
| `XAUUSD` | 0.5 | 1 (día siguiente) | 1 |
| `JP225` | 0.5 | 1 (día siguiente) | 2 |
| `HK50` | 0.5 | 1 (día siguiente) | 3 |
| `UK100` | 0.5 | 0 (mismo día) | 4 |

El orden intradía `1–4` sigue el orden en que se listan los activos. Ahora puedes cambiarlo desde **Activos → Editar**, sin entrar al SQL Editor.

**Cuenta por defecto para cada usuario:**

| Campo | Valor |
| --- | --- |
| `nombre` | `Cuenta Principal` |
| `capital_base` | `1000` |
| `riesgo_por_operacion` | `0.01` (1 %) |
| `interes_compuesto` | `true` |
| `moneda` | `USD` |
| `max_daily_dd_pct` / `max_total_dd_pct` | `NULL` (sin definir) |
| `tipo_dd_total` | `estatico` |
| Activos vinculados | `XAUUSD`, `JP225`, `HK50`, `UK100` con `activo_en_simulacion = true` |

La cuenta no se inserta “a mano” con un dueño fijo: la función `bootstrap_default_portfolio(uuid)` la crea para el usuario que corresponda. La llama el trigger `on_auth_user_created` al dar de alta un usuario y, durante la ejecución del script, se recorre `auth.users` para los usuarios que ya existían. Si un usuario ya tiene algún portafolio, el seed no le crea otro.

**`public.trades` no recibe ningún `INSERT` en el script. Permanece con 0 filas.**

### 3.3 Row Level Security

RLS está activado en las cuatro tablas. Todas las políticas son para el rol `authenticated`; `anon` no tiene permisos de tabla.

| Tabla | SELECT | INSERT / UPDATE / DELETE |
| --- | --- | --- |
| `portfolios` | Solo filas con `user_id = auth.uid()` | Solo el dueño; `WITH CHECK` exige que `user_id` sea el usuario actual. |
| `portfolio_assets` | Solo vínculos cuyo portafolio pertenece al usuario | Solo si el portafolio padre pertenece al usuario (se comprueba en `USING` y `WITH CHECK`). |
| `trades` | Solo filas con `user_id = auth.uid()` | Solo el dueño, y el `portfolio_id` debe pertenecerle. |
| `assets` | Cualquier usuario autenticado (catálogo compartido) | `INSERT` y `UPDATE` para cualquier usuario autenticado. **Sin `DELETE` para usuarios**: borrar sigue reservado a SQL Editor / `service_role` (los trades usan `ON DELETE RESTRICT`). |

> **Sobre `assets` (Fase 2):** el catálogo es compartido y editable por cualquier usuario autenticado. No hay columna de propietario por activo: si dos usuarios comparten proyecto, ambos pueden editar el mismo activo. Es la política pedida para poder crear y editar activos desde `/activos`. El `DELETE` no se abrió; para una gestión con propietario por activo o por rol administrador habría que añadir columna/políticas nuevas.

También se revocan permisos de tabla a `anon` y se conceden los mínimos a `authenticated` como segunda capa de defensa. En `assets`, `authenticated` recibe `SELECT, INSERT, UPDATE` y uso de la secuencia `assets_id_seq`; no recibe `DELETE`.

### 3.4 Parche rápido de activos (Fase 2)

Si ya tenías el esquema de la Fase 1 aplicado, este es el bloque suelto para pegar en Supabase. También está en [`supabase/patch_assets_rls.sql`](supabase/patch_assets_rls.sql) y ya integrado en `schema_supabase.sql`.

```sql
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
```

No se añade política `DELETE`. La app usa `INSERT` y `UPDATE` a través de su sesión autenticada; la secuencia es necesaria para que el `id serial` genere el siguiente identificador.

### 3.5 Storage

El script crea el bucket **privado** `trade-images`:

- Límite de 5 MB por archivo.
- Tipos permitidos: `image/jpeg`, `image/png`, `image/webp`.
- Convención de ruta: `{user_id}/{trade_id}/{archivo}` p. ej. `9f1c…/7bd2…/entrada.png`.
- Políticas en `storage.objects` para `SELECT`, `INSERT`, `UPDATE` y `DELETE`: solo el dueño de la primera carpeta (`storage.foldername(name)[1] = auth.uid()`) puede operar sobre sus archivos.

`trades.imagen_url` guarda una URL `https://` (por ejemplo, una URL firmada del bucket). La subida desde la interfaz llegará con el formulario de operaciones; el bucket y las políticas ya están listos.

### 3.6 Re-ejecutar el script

- `CREATE TABLE IF NOT EXISTS`, `INSERT … ON CONFLICT DO NOTHING`, `CREATE OR REPLACE FUNCTION` y `DROP POLICY IF EXISTS` hacen el script seguro de repetir.
- No sobrescribe datos existentes ni re-vincula activos que hayas quitado de una cuenta ya creada.
- Los triggers `on_auth_user_created` se recrean con `DROP TRIGGER IF EXISTS` antes de crearlos.
- `notify pgrst, 'reload schema'` fuerza a la API REST de Supabase a recargar la caché del esquema.

---

## 4. Autenticación y protección de rutas

La app usa [`@supabase/ssr`](https://supabase.com/docs/guides/auth/server-side/nextjs) para mantener la sesión en cookies y validarla en servidor.

| Archivo | Responsabilidad |
| --- | --- |
| `src/lib/supabase/config.ts` | Lee y valida `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_ANON_KEY`. Reconoce los placeholders del `.env.example` y muestra el aviso de configuración en vez de romperse. |
| `src/lib/supabase/client.ts` | Cliente de navegador (`createBrowserClient`), singleton perezoso. Lo usan login, logout, la carga inicial del workspace y todas las escrituras (trades, cuentas, activos, simulación). |
| `src/lib/supabase/server.ts` | Cliente de servidor memoizado por petición (`cache`), `getServerSession()` (llama a `auth.getUser()`; se usa en `/login`) y `getProxyValidatedSession()` (helper heredado de lectura local para código de servidor). Las rutas privadas ya no usan consultas de servidor. |
| `src/lib/supabase/proxy.ts` + `src/proxy.ts` | En Next.js 16 el antiguo middleware es `proxy.ts`. Refresca la sesión, valida con `getUser()` y redirige: sin sesión → `/login`; con sesión en `/login` → `/`. |
| `src/app/(app)/layout.tsx` | Layout estático: no lee cookies ni consulta Supabase. Monta `WorkspaceShell` (cliente), que carga los datos una vez y muestra el shell. El proxy es quien protege la petición inicial. |
| `src/components/providers/WorkspaceProvider.tsx` | Contexto de datos cliente: `getSession()` local + cuatro lecturas en paralelo con el cliente de navegador; mantiene en memoria portfolios, assets, vínculos, trades y cuenta activa; expone mutaciones optimistas y `refreshWorkspace()`. |
| `src/app/login/page.tsx` + `src/components/auth/LoginForm.tsx` | Pantalla de acceso. Valida, traduce errores de Supabase Auth, permite mostrar la contraseña y respeta un destino interno seguro (`?next=/cuentas`). |
| `src/components/auth/SignOutButton.tsx` | Cierra sesión en Supabase (con intento `local` de respaldo si falla la red), limpia cookies y vuelve a `/login`. |

**Flujo de una petición protegida:** proxy → `getUser()` valida y refresca la sesión → Next sirve el layout y la página estáticos (sin datos) → `WorkspaceProvider` monta en el navegador, comprueba la sesión en cookies y lanza las cuatro lecturas en paralelo con el cliente de Supabase → RLS filtra cada fila. Al navegar entre pestañas ya no hay petición de datos a Next ni a Supabase: las vistas leen el contexto en memoria. Aunque alguien saltara la interfaz, RLS sigue impidiendo leer o escribir datos ajenos (salvo el catálogo compartido de activos, editable por diseño).

`sanitizeNextPath()` rechaza URLs absolutas, `//`, barras invertidas y caracteres de control para evitar redirecciones abiertas. Los errores de acceso se muestran con mensajes genéricos y útiles (credenciales incorrectas, correo sin confirmar, rate limit, red).

> No hay flujo de registro ni recuperación de contraseña en la interfaz. El primer usuario se crea desde el panel de Supabase; para restablecer una contraseña, usa Authentication → Users.

---

## 5. PWA

| Pieza | Dónde | Detalle |
| --- | --- | --- |
| Manifest | `public/manifest.json` | `name`, `short_name`, `start_url: /?source=pwa`, `display: standalone`, colores oscuros, shortcuts a Panel / Cuentas / Activos. |
| Iconos | `public/icons/` y `src/app/` | `icon.svg`, `icon-192/512.png`, `maskable-192/512.png`, `apple-touch-icon.png`, `favicon.ico`. Se generan con `npm run icons` desde una única geometría. |
| Service worker | `public/sw.js` | Navegaciones **red primero**; nunca guarda HTML autenticado en caché. Recursos `/_next/static/`, iconos y manifest: stale-while-revalidate. Supabase y otros orígenes quedan fuera. |
| Fallback offline | `public/offline.html` | Página autocontenida con el estilo de Racha. Se muestra si una navegación falla sin red. |
| Registro | `src/components/pwa/ServiceWorkerRegistrar.tsx` | Registra `/sw.js` solo en producción, tras `load`. |
| Instalación | `src/components/pwa/InstallAppCard.tsx`, `src/lib/pwa/install.ts` | Escucha `beforeinstallprompt` desde el primer render, lanza el prompt nativo en Ajustes y ofrece instrucciones manuales en iOS Safari. |
| Metadatos | `src/app/layout.tsx` | `manifest`, `themeColor`, `appleWebApp`, `viewport-fit=cover` y safe areas para notch. |

**Instalar en Android / escritorio:** abre la app en Chrome o Edge (en producción, HTTPS o localhost), pulsa el icono de instalar de la barra de direcciones o entra en **Ajustes → Cómo instalarla / Instalar aplicación**.

**Instalar en iOS:** Safari → Compartir → **Añadir a pantalla de inicio**. El botón de Ajustes muestra estas indicaciones cuando el prompt nativo no está disponible.

**Seguridad de la caché:** el service worker no cachea respuestas de Supabase ni navegaciones HTML. En un dispositivo compartido, cerrar sesión y que otro usuario abriera la app no expone datos de la sesión anterior desde la caché.

---

## 6. Motor estadístico (`src/lib/tradingAnalytics.ts`)

El corazón de la Fase 2 es un módulo **puro**, sin React ni Supabase, con pruebas unitarias. Se usa desde [`src/app/(app)/analitica/page.tsx`](src/app/(app)/analitica/page.tsx) y también puedes llamarlo desde cualquier otro componente.

```ts
import {
  calculateTradingAnalytics,
  simulationAssetsFromLinks,
} from "@/lib/tradingAnalytics";

const analytics = calculateTradingAnalytics({
  trades,          // Trade[] del portafolio activo
  portfolio,       // Portfolio activo (capital, riesgo, DD, tipo, interés compuesto…)
  assets: simulationAssetsFromLinks(activeLinks), // activos con activo_en_simulacion = true
  now: new Date(), // opcional; inyectable para tests
});
```

### 6.1 Fecha operativa automática (America/Bogota)

- `getBogotaDateTime(now?)` → fecha/hora en Bogotá independiente de la zona del servidor (`date`, `time`, `dateTime` con offset −05:00).
- `getOperationalDate(desplazamientoDia, now?)` → suma 0 o 1 día calendario a la fecha de Bogotá.
- `getOperationalDateForAsset(asset, now?)` → atajo que lee `desplazamiento_dia` (`UK100`: 0, mismo día; `XAUUSD`/`JP225`/`HK50`: 1, día siguiente).
- `meta.operationalDates` incluye la fecha operativa sugerida para cada activo activo y la UI la muestra en `/analitica`.
- La suma se hace sobre calendario UTC de la fecha ya convertida a Bogotá, así que no hay saltos por zona horaria. Colombia no aplica DST.

### 6.2 Universo, orden y dinero

- **Solo entran operaciones cuyo `asset_id` esté en `assets`** (los activos activos de la simulación). Las de activos pausados se excluyen y se reportan en `meta.excludedInactiveAssetTrades`.
- Orden canónico: `fecha_operativa` ↑ → `orden_intradia` del activo ↑ → `created_at` ↑ → `id` ↑.
- **1R en dinero** = `equity × riesgo_por_operacion` si `interes_compuesto = true`; si es `false`, `capital_base × riesgo_por_operacion`.
- Con interés compuesto, cada operación arriesga el mismo porcentaje del equity que hay antes de ella: el equity pasa a `equity × (1 + resultado_r × riesgo)` en cada trade. Sin interés compuesto, cada R vale siempre lo mismo.
- Con 0 trades, todos los importes y conteos parten de 0 y las métricas sin muestra son `null`; nunca hay `NaN` ni `Infinity`.

### 6.3 Salud de cuenta (reglas de prop firm)

`accountHealth` se valúa a la **fecha de hoy en America/Bogota**. Solo cuentan operaciones con `fecha_operativa <= hoy`; las de fecha operativa futura (por ejemplo, un activo con desplazamiento 1 operado hoy) se informan en `pendingFutureTrades`.

| Concepto | Fórmula / convención |
| --- | --- |
| Drawdown diario actual | Pérdida desde el equity de inicio de hoy hasta el equity actual: `max(0, startEquity − currentEquity)`. Porcentaje sobre `startEquity`. |
| Límite diario | `max_daily_dd_pct % × startEquity`; umbral = `startEquity − límite`. `breached` se activa si el **mínimo intradía observable de hoy** (orden de trades por `created_at`) tocó el umbral, aunque al cierre se haya recuperado. |
| Drawdown total estático | `max(0, capital_base − currentEquity)`, porcentaje sobre `capital_base`. Límite y umbral sobre `capital_base`. |
| Drawdown total trailing | `max(0, peakEquity − currentEquity)`, porcentaje sobre `peakEquity` (máximo equity alcanzado, incluidos los movimientos intradía de las operaciones ya contabilizadas). Límite = `max_total_dd_pct % × peakEquity`; el umbral sube con cada nuevo máximo. |
| Margen restante ($) | Distancia desde el equity actual al umbral del límite: `max(0, currentEquity − limitEquity)`. Si no hay límite configurado, `null`. |
| Margen restante (R) | `margen $ / 1R actual`, con 1R calculado al equity actual y tu tipo de interés. `null` si no hay límite o si 1R = 0. |

Los límites nulos (`NULL`) significan «sin definir» y no bloquean; el drawdown se sigue midiendo igual. Para el total trailing se usa un trailing porcentual sobre el máximo equity (no un trailing de dólares fijo).

### 6.4 Edge por operación (`edge`)

- Total ops, ganadoras (`> 0R`), perdedoras (`< 0R`) y breakeven (`= 0R`); `% acierto = ganadoras / total`.
- `averageWinR` = ganancia bruta / ganadoras; `averageLossR` = pérdida bruta / perdedoras **con signo negativo**.
- `payoffReal = averageWinR / |averageLossR|`; `averageRRObjetivo` = media aritmética de `rr_objetivo` de los activos activos; `payoffVsTargetRR = payoffReal − averageRRObjetivo`. También se expone `averagePlannedRR` (media de `rr_planificado` de las operaciones).
- `% acierto de equilibrio = 1 / (1 + payoff)` (`breakEvenWinRate` en fracción y `breakEvenWinRatePct` en %).
- `marginOverBreakEvenPct = % acierto − % equilibrio`, en puntos porcentuales.
- `expectancyR` = media de `resultado_r`; `profitFactor = ganancias brutas / pérdidas brutas` (`null` si no hay pérdidas).
- Kelly completo: `p − (1 − p) / payoff`, con `p = % acierto / 100`; puede ser negativo (sin ventaja). Se expone `kellyFraction` y `kellyPct`.
- Rachas ganadoras/perdedoras máximas: un `0R` corta ambas rachas.

### 6.5 Curva diaria y riesgo (`daily`, `breakdowns`, `losingStreaks`, `nextDay`)

- **Serie diaria:** un punto por cada fecha operativa con operaciones (días de actividad), no se rellenan días sin trades. Incluye `dailyR`, `cumulativeR`, equity de inicio/fin, PnL y retorno diario en $, `riskPerRUsd`, drawdown R/$ y `inDrawdown`.
- **Estadísticas diarias:** promedio, desviación estándar muestral (`n − 1`), desviación a la baja `sqrt(Σ min(0, r)² / n)` con MAR 0, Sharpe y Sortino anualizados con `√252` (tasa libre de riesgo 0). Si no hay muestra suficiente (`n < 2`) o el denominador es 0, el resultado es `null`.
- **Drawdown máximo (R y $)** y factor de recuperación se calculan con **cierres diarios**: `netProfit$ / maxDrawdown$` y también `recoveryFactorR = R acumulado / maxDrawdownR`. `pctDaysInDrawdown` = porcentaje de días de actividad que cierran por debajo del máximo previo.
- **Percentil 5 y mediana diaria:** interpolación lineal (equivalente a `PERCENTILE.INC` de una hoja de cálculo).
- **Día de la semana:** siempre 5 buckets de lunes a viernes; sábado y domingo se agrupan aparte en `weekend` para no perder operaciones.
- **Semana a semana (lunes a domingo):** desde la primera hasta la última semana con actividad, rellenando con ceros las semanas vacías. **Mes a mes:** del primer al último mes con actividad, también con meses vacíos en cero. Cada bucket trae días, trades, total R, media diaria, expectativa, win rate, factor de beneficio, días positivos/negativos/planos y mejor/peor día.
- **Rachas perdedoras reales vs. esperadas:** se agrupan las rachas consecutivas de `resultado_r < 0` en longitudes `1, 2, 3, 4, 5+` (una ganadora o un `0R` corta la racha). El modelo teórico es Bernoulli con `q = perdedoras / totalOps` y `p = 1 − q`; el número esperado de rachas maximales de longitud exacta `k < N` es `q^k · (2p + (N − k − 1) · p²)` y para `k = N` es `q^N`. Se suman por bucket y se comparan con las reales.
- **Día siguiente:** para cada fecha con operaciones se mira la **siguiente fecha operativa presente en la serie**. Se agrupa por cómo cerró la anterior: ganador (`> 0R`), perdedor (`< 0R`) o `0R`; se reporta cuántas transiciones hubo, R medio del día siguiente y % de días siguientes positivos. La última fecha no tiene siguiente y no cuenta.

> Las definiciones anteriores son las que usa el motor y están documentadas también en la cabecera de `src/lib/tradingAnalytics.ts`. Si tu prop firm mide el DD diario sobre el capital inicial en lugar del equity de inicio del día, o prefiere días naturales con ceros, es un cambio localizado en `computeAccountHealth` / `computeDailyAnalytics`; las pruebas unitarias sirven de red de seguridad.

---

## 7. Fase 3: registro rápido, simulador, cuentas y respaldo

### 7.1 Cuenta activa y selector

- La cuenta activa se guarda en la cookie `racha-cuenta` (un año, `SameSite=Lax`), que se escribe al crear una cuenta y al cambiarla en el selector superior. También se lee `?cuenta=` si existe. La prioridad es **query → cookie → primer portafolio** y la resuelve el servidor con `resolveActivePortfolio` (`src/lib/portfolio/active.server.ts`).
- El mismo id se usa en `/`, `/analitica`, `/historial`, `/cuentas` y `/ajustes`. Al guardar, eliminar o cambiar de activo en la simulación se llama a `router.refresh()` para que los Server Components vuelvan a leer Supabase y recalcular todo.

### 7.2 Registro rápido, edición y borrado de operaciones

- **Dónde se abre:** botón «Registrar trade» en la cabecera de `/` y `/historial`, botón lateral fijo en escritorio, FAB táctil en móvil (por encima de la barra inferior) y CTA en los estados vacíos. Todos abren el mismo `QuickTradeProvider`.
- **Alta:** el formulario solo lista los activos vinculados al portafolio activo, ordenados por `orden_intradia`. La fecha operativa inicial se calcula con `getOperationalDateForAsset(asset, new Date())` en la zona `America/Bogota` y es editable; un toque en el texto «Automática: …» la restaura. El botón verde usa `rr_objetivo` del activo (p. ej. `+0,5R`) y el rojo fija `−1R`; el campo libre admite cualquier decimal finito.
- **Columnas escritas:** `portfolio_id`, `asset_id`, `fecha_operativa`, `resultado_r` (redondeado a 4 decimales), `rr_planificado` (objetivo del activo al seleccionarlo; en edición se conserva el guardado si el activo no cambia), `etiqueta_ejecucion` (catálogo cerrado o `null`) y `notas` (recortadas o `null`). La edición actualiza por `id` sin tocar `portfolio_id`.
- **Borrado:** siempre hay un diálogo de confirmación propio con fecha, activo y resultado; si se confirma, se ejecuta `delete … select("id")` y se comprueba que la fila realmente se borró. Al guardar o eliminar se muestra un toast, se cierra el diálogo y `router.refresh()` recalcula KPIs, salud, curvas y desgloses.
- **Acciones:** la tarjeta «Últimas operaciones» de `/` y la tabla/tarjetas de `/historial` tienen botones de editar y eliminar por fila. El historial conserva la cuenta activa y se enlaza desde «Historial completo».
- **Errores:** los códigos de constraints, RLS, FK y fila inexistente se traducen a mensajes en español; no se cierra el formulario si falla el guardado.

### 7.3 Simulador en vivo y línea de drawdown total

- Los chips de activos (`SimulationAssetChips`) aparecen bajo la cabecera en `/` y `/analitica`. Activan o pausan `portfolio_assets.activo_en_simulacion` con un `UPDATE` por `id` y `portfolio_id`; el cambio es optimista, se revierte si falla, bloquea todos los botones mientras guarda y después ejecuta `router.refresh()`.
- En `/`, los KPIs y la curva rápida usan solo operaciones cuyo `asset_id` está dentro de la simulación; la tarjeta «Últimas operaciones» sigue mostrando todo el diario. La sección **Salud de la cuenta** se reutiliza del motor de `/analitica`: `calculateTradingAnalytics({ trades, portfolio, assets: simulationAssets })`. En `/analitica` los chips alimentan directamente `simulationAssetsFromLinks`.
- En el gráfico diario, cuando el modo activo es **USD** y la cuenta tiene límite de drawdown total, se dibuja una línea horizontal roja punteada en `accountHealth.total.limitEquityUsd` (el mismo nivel que usa el motor). El dominio Y se amplía para incluir el umbral aunque quede fuera del rango de la curva, y una leyenda indica el tipo (estático/trailing), el porcentaje y el importe exacto. En modo R no se dibuja: el umbral solo tiene sentido monetario.

### 7.4 Gestión de cuentas

- `/cuentas` es un componente cliente (`PortfoliosManager`) alimentado por Server Components. El diálogo permite nombre, capital base, **riesgo por operación en %** (se persiste como fracción: `valor / 100`), interés compuesto sí/no, moneda ISO de tres letras, límites opcionales de drawdown diario y total, tipo de drawdown total (estático/trailing) y checkboxes de activos del catálogo.
- Al crear: `INSERT` en `portfolios … select().single()`, `INSERT` de los vínculos en `portfolio_assets` con `activo_en_simulacion: true` y la nueva cuenta pasa a ser la activa (cookie + `router.refresh()`). Si fallan los vínculos se intenta revertir el alta para no dejar una cuenta a medias.
- Al editar: se actualizan los campos y se sincronizan los vínculos; los existentes conservan su flag de simulación y los nuevos entran activos. Al eliminar: confirmación explícita que avisa de que el `ON DELETE CASCADE` borrará también vínculos y operaciones; si era la activa, la cookie pasa al siguiente portafolio o se borra.
- El nombre duplicado (`23505`), los checks (`23514`), permisos (`42501`) y otros errores se muestran en español. La validación de la UI redondea riesgo a 5 decimales de fracción y límites a 2 decimales.

### 7.5 Respaldo CSV

- Tarjeta **Respaldo** en `/ajustes` con dos acciones de un toque: operaciones de la **cuenta activa** o de **todas las cuentas**. Los datos se cargan en el servidor y el archivo se construye en el navegador con `Blob` y `URL.createObjectURL`.
- Formato: **BOM UTF-8**, separador `;`, fin de línea CRLF, cabeceras `Cuenta; Fecha operativa; Activo; Resultado (R); R:R planificado; Etiqueta de ejecución; Notas; Creada (ISO)`. Se entrecomillan las celdas con `;`, comillas o saltos de línea y se neutralizan fórmulas de texto que empiecen por `= + - @` (prefijo `'`). Resultado y R:R salen con 4 y 3 decimales fijos.
- Los nombres de archivo son `racha_operaciones_<slug-de-cuenta>_<YYYY-MM-DD>.csv` y `racha_operaciones_todas_las_cuentas_<YYYY-MM-DD>.csv`, con la fecha de Bogotá. Los botones se deshabilitan si no hay filas y muestran contadores por acción. No se exportan capturas.
- La lógica pura vive en `src/lib/csvExport.ts` y tiene pruebas unitarias propias.

---

## 8. WorkspaceProvider y navegación 100 % cliente (Fase 4)

- **Rutas privadas estáticas:** `src/app/(app)/layout.tsx` ya no lee cookies ni consulta Supabase; solo monta `WorkspaceShell`. Las seis páginas son wrappers estáticos con `metadata` que renderizan vistas cliente (`DashboardView`, `PortfoliosManager`, `AssetsManager`, `AnalyticsPageView`, `HistoryView`, `SettingsView`). El build las marca como `○ (Static)`: al navegar, Next no ejecuta Server Components con datos.
- **Carga única en el navegador:** `WorkspaceProvider` comprueba la sesión local con el cliente de Supabase de navegador (`auth.getSession()`) y lanza en paralelo, con `Promise.all`, las lecturas de `portfolios`, `assets`, `portfolio_assets` y `trades` (todas las cuentas del usuario). Normaliza los numéricos, ordena y guarda todo en un único estado en memoria. La cuenta activa se elige con la prioridad `?cuenta=` → cookie `racha-cuenta` → primer portafolio. Solo se seleccionan las columnas que usa la app (sin `imagen_url`).
- **Sin red al cambiar de pestaña:** las vistas leen `useWorkspace()`; no hay consultas por ruta. El selector de cuenta actualiza el estado en memoria, la cookie y `?cuenta=` con `history.replaceState` (sin `router.push` ni RSC). Los enlaces del menú y la barra inferior usan `prefetch={true}`, `/historial` se prebusca además de forma proactiva y `AppShell` mantiene el estado activo optimista (`pendingHref`) sincronizado con `usePathname()`.
- **Mutaciones optimistas:** trades, cuentas, activos y el toggle `activo_en_simulacion` actualizan el estado en memoria antes de esperar a Supabase. Los IDs de trades y cuentas nuevas se generan en cliente (UUID); si la escritura falla se revierte la instantánea. Si la escritura tiene éxito, el provider llama a `refreshWorkspace()` en segundo plano. Un contador de mutaciones en vuelo y una revisión evitan que una lectura de revalidación vieja pise una actualización optimista más reciente.
- **Cascadas locales:** eliminar una cuenta quita también sus vínculos y trades del estado; editar un activo actualiza su copia embebida en vínculos y trades; crear una cuenta la deja activa de inmediato. El borrado de un trade o cuenta se refleja antes de que termine el DELETE.
- **`loading.tsx` como respaldo:** se conservan los skeletons oscuros de `WorkspaceLoading` en `(app)` y en las rutas principales para transiciones no prefetched; en el uso normal con prefetch no llegan a mostrarse porque el cambio de vista es inmediato.
- **Prueba local (Chrome headless + Supabase simulado con 120 ms de lectura y 700 ms de escritura):** tras la carga inicial, navegar por `/cuentas`, `/activos`, `/analitica`, `/ajustes`, `/historial` y `/` produjo **0 peticiones al servidor de Next y 0 lecturas/escrituras REST**; las vistas se renderizaron en decenas de milisegundos hasta ~200 ms (incluido el cálculo del motor en Analítica), con el estado activo marcado al instante. Crear/editar/eliminar trade, crear/editar activo, crear/editar/eliminar cuenta y cambiar la simulación se vieron en pantalla antes de terminar el mock de 700 ms y persistieron tras la revalidación. Al recargar se reconstruyó el workspace y se respetó la cuenta activa guardada.

---

## 9. Estructura del proyecto

```text
.
├─ schema_supabase.sql          # Esquema completo + RLS + Storage + seed (0 trades)
├─ supabase/
│  └─ patch_assets_rls.sql      # Parche suelto Fase 2: INSERT/UPDATE de assets
├─ tests/
│  ├─ tradingAnalytics.test.mjs # 23 pruebas del motor (node:test + tsx)
│  └─ csvExport.test.mjs        # 4 pruebas de BOM, comillas, fórmulas y nombres
├─ .env.example                 # Plantilla de variables públicas
├─ public/
│  ├─ manifest.json
│  ├─ sw.js
│  ├─ offline.html
│  └─ icons/                    # Iconos any / maskable / Apple / SVG
├─ scripts/generate-icons.mjs   # Genera iconos con sharp a partir de una sola marca
├─ src/
│  ├─ proxy.ts                  # Next 16 proxy: refresco y protección de sesión
│  ├─ app/
│  │  ├─ layout.tsx             # Metadatos, fuentes, PWA, globals
│  │  ├─ globals.css            # Tailwind 4 + tokens, componentes visuales y diálogo
│  │  ├─ login/page.tsx         # Acceso (público)
│  │  ├─ (app)/
│  │  │  ├─ layout.tsx          # Static: WorkspaceShell (cliente), sin datos server
│  │  │  ├─ loading.tsx         # Skeletons de respaldo (y loading.tsx por subruta)
│  │  │  ├─ page.tsx            # Wrapper estático → DashboardView
│  │  │  ├─ cuentas/page.tsx    # Wrapper → PortfoliosManager (useWorkspace)
│  │  │  ├─ historial/page.tsx  # Wrapper → HistoryView
│  │  │  ├─ activos/page.tsx    # Wrapper → AssetsManager (useWorkspace)
│  │  │  ├─ analitica/page.tsx  # Wrapper → AnalyticsPageView
│  │  │  └─ ajustes/page.tsx    # Wrapper → SettingsView
│  │  ├─ not-found.tsx
│  │  └─ error.tsx
│  ├─ components/
│  │  ├─ analytics/             # AnalyticsPageView, AnalyticsView y DailyCapitalChart
│  │  ├─ assets/AssetsManager.tsx # Tabla/tarjetas + diálogo alta/edición
│  │  ├─ auth/                  # LoginForm, SignOutButton
│  │  ├─ brand/Brand.tsx        # Marca Racha reutilizable
│  │  ├─ dashboard/             # DashboardView + gráficas, KPIs y tarjetas del panel
│  │  ├─ export/ExportCsvCard.tsx
│  │  ├─ history/HistoryView.tsx
│  │  ├─ layout/                # AppShell (5 accesos), UserAvatar
│  │  ├─ portfolios/PortfoliosManager.tsx  # CRUD de cuentas y vínculos
│  │  ├─ providers/             # WorkspaceProvider (estado cliente) + WorkspaceShell
│  │  ├─ settings/SettingsView.tsx
│  │  ├─ simulation/SimulationAssetChips.tsx
│  │  ├─ trades/                # QuickTradeProvider, TradeFormDialog, QuickTradeControls
│  │  ├─ pwa/                   # Registro SW, listening de instalación, tarjeta
│  │  └─ ui/                    # PageHeader, WorkspaceLoading, WorkspaceErrorState, useModalDialog
│  ├─ lib/
│  │  ├─ auth/redirect.ts       # Sanitizado de next + traducción de errores
│  │  ├─ csvExport.ts           # CSV puro: escape, BOM, nombres de archivo
│  │  ├─ data/workspace.ts      # Lecturas server heredadas (ya no se usan en rutas privadas)
│  │  ├─ portfolio/active.ts    # Cookie cliente y elección de cuenta activa
│  │  ├─ portfolio/active.server.ts
│  │  ├─ pwa/install.ts
│  │  ├─ supabase/              # config, client, server, proxy
│  │  ├─ trading/metrics.ts     # Métricas rápidas del panel (Fase 1)
│  │  ├─ tradingAnalytics.ts    # Motor estadístico completo (Fase 2)
│  │  └─ format.ts              # Formatos es-CO, fechas, cn
│  └─ types/trading.ts          # Tipos del dominio
└─ docs/screenshots/            # Capturas de la interfaz
```

---

## 10. Scripts

| Comando | Qué hace |
| --- | --- |
| `npm run dev` | Servidor de desarrollo en `http://localhost:3000`. |
| `npm run build` | Build de producción de Next.js (Turbopack). |
| `npm run start` | Sirve el build de producción. |
| `npm run typecheck` | `tsc --noEmit`. |
| `npm test` | Pruebas unitarias del motor y del CSV (`tsx --test tests/tradingAnalytics.test.mjs tests/csvExport.test.mjs`). |
| `npm run icons` | Regenera iconos y favicon desde `scripts/generate-icons.mjs`. |

---

## 11. Verificación realizada

- `npm run typecheck` ✅
- `npm run build` ✅ (Next.js 16.5.3; incluye `/`, `/cuentas`, `/activos`, `/analitica`, `/historial`, `/ajustes` y `/login`)
- `npm test` ✅ — **27 pruebas**: 23 del motor (fechas Bogotá/bisiesto, 0 trades, edge, interés compuesto, salud estática/trailing, límites y márgenes, desgloses con relleno de huecos, rachas reales vs. teóricas, día siguiente y salidas finitas) y 4 del CSV (BOM/CRLF/cabeceras, escape de comillas y `;`, neutralización de fórmulas, nombres de archivo).
- **WorkspaceProvider y navegación cliente (Chrome headless + Supabase simulado con 120 ms por lectura y 700 ms por escritura):** las seis rutas privadas se generaron como `○ (Static)`. Tras la carga inicial, las navegaciones cliente no produjeron ninguna petición al servidor de Next ni lecturas/escrituras REST; el estado activo cambió al instante y las vistas tardaron entre ~30 y ~200 ms en pintar (incluido el motor de Analítica). Las peticiones de mutación optimista de trade, activo, cuenta y simulación se reflejaron en pantalla antes de los 700 ms del mock y persistieron tras la revalidación; una recarga completa reconstruyó el workspace desde la sesión/cookie. 0 errores y advertencias de runtime en la corrida final.
- SQL probado con **PostgreSQL en memoria (PGlite)** y stubs de `auth`/`storage`:
  - esquema Fase 1: seed, trigger, RLS entre dos usuarios, Storage por carpeta, idempotencia;
  - Fase 2: `authenticated` inserta/actualiza activos y usa la secuencia, `DELETE` bloqueado, constraints de símbolo/R:R/desplazamiento activas, aislamiento de portfolios/trades intacto;
  - parche suelto aplicado sobre un estado de permisos de Fase 1 y re-ejecución completa del esquema.
- Flujos probados en **Chrome headless** contra un Supabase local simulado (solo para pruebas; no forma parte del repo):
  - `/analitica` sin sesión → login conservando `next`;
  - `/analitica` con 0 trades (salud calculada, estado vacío honesto, sin Recharts);
  - alta de `NAS100` desde `/activos`, validación de símbolo vacío, error de duplicado, cierre con Escape, edición (R:R, orden y desplazamiento), reordenación y persistencia tras recargar;
  - `/analitica` con 12 operaciones de prueba: salud, edge, Recharts, cambio R ↔ USD, desgloses, rachas y día siguiente;
  - selector de cuenta en `/analitica` conservando la ruta y recalculando la cuenta activa;
  - móvil 390 px: 5 accesos en la barra inferior, analítica sin overflow horizontal y diálogo de activo dentro del viewport;
  - 0 errores de runtime inesperados y 0 advertencias en la corrida final (el 409 del duplicado deliberado se filtra como error de red esperado).
- En la Fase 1 también quedaron verificados login/logout, redirecciones, PWA, service worker, caché offline y modo sin configurar.

### Fase 3 (Chrome headless contra Supabase local simulado, fixture temporal fuera del repo)

- **Registro rápido:** alta de UK100 con fecha automática de hoy y `+0,5R`; segundo trade XAUUSD con fecha automática de mañana visible, editada manualmente a hoy y resultado `−1R`; siguiente enlace `Automática:` restaura la fecha; botones verde/rojo y campo libre; etiquetas y notas persisten; toast y estado en memoria actualizan KPIs, salud y curva.
- **Editar y borrar:** edición desde «Últimas operaciones» (`+1,25R`, etiqueta `Spread/Noticia`), borrado con confirmación cancelada y luego aceptada; edición desde `/historial` y estado vacío tras borrar. Se verificó que borrar recalcula el R acumulado y la salud.
- **Simulador en vivo:** en `/`, apagar XAUUSD hace desaparecer su pérdida de KPIs y salud (DD diario vuelve a 0) y volver a encenderlo restaura `−0,50 R` y `0,50%`; la curva se mantiene. En `/analitica`, excluir XAUUSD pasa las operaciones de 12 a 9 y volver a incluirlo restaura 12.
- **Línea de drawdown total:** en modo USD con límite trailing del 8 % se pinta una línea de referencia roja (`#ff8b7b`, punteada) en `$4.738,83` con leyenda; en modo R desaparece. El tick/leyenda incluye el umbral.
- **Cuentas:** validación de nombre vacío; alta de «Cuenta Fondo» en EUR con capital 2.500, riesgo 1,5 %, interés no, DD 2,50 % / 8 %, trailing y 3 activos vinculados; queda activa y el selector, los chips y el registro rápido la usan; edición a 3.000 / 2 % / interés sí / 4 activos; eliminación de «Cuenta Principal» con cancelar y confirmar, y comprobación de que el selector queda con una sola cuenta.
- **CSV:** descarga de la cuenta activa y de todas las cuentas con BOM, 12 filas, cabeceras correctas, notas con `;` entrecomilladas; usuario con dos cuentas exporta 2 filas de cuentas distintas y nombres de archivo esperados.
- **Móvil 390 px:** FAB visible por encima de la barra inferior de 5 accesos, cajón de registro y footer dentro del viewport, sin overflow horizontal en `/` y `/cuentas`; el modal mantiene el scroll interno y el footer fijo. Se corrigió el `max-height` nativo de `<dialog>` que podía recortar el footer en pantallas altas.
- **Runtime:** 0 errores y 0 advertencias en la corrida final.

> **Pendiente de tu lado:** ejecutar [`schema_supabase.sql`](schema_supabase.sql) de nuevo (o el parche de [`supabase/patch_assets_rls.sql`](supabase/patch_assets_rls.sql)) en tu proyecto real de Supabase si aún no lo hiciste en Fase 2. El SQL se probó en PostgreSQL en memoria, no contra tu proyecto alojado. **La Fase 3 no añadió SQL nuevo**: las políticas existentes de `portfolios`, `portfolio_assets` y `trades` ya permiten INSERT/UPDATE/DELETE al propietario. Las capturas con datos usan fixtures locales; tu base sigue arrancando con **0 operaciones**.

---

## 12. Seguridad y mantenimiento

- La clave `anon`/`publishable` es pública por diseño; la seguridad real reside en RLS. **Nunca** uses `service_role` en el cliente ni la subas al repositorio.
- El catálogo `assets` es compartido y editable por cualquier usuario autenticado (Fase 2). Si en el futuro abres el registro a más personas y quieres que cada una edite solo sus activos, añade `user_id`/rol y ajusta las políticas `assets_*`; hoy la política pedida es global.
- Para cambios de esquema, añade un archivo SQL nuevo o actualiza `schema_supabase.sql` manteniéndolo idempotente y documenta las políticas.
- Si cambias las rutas o estrategias del service worker, incrementa `VERSION` en `public/sw.js`.
- La Fase 3 mantiene las escrituras en el cliente con RLS (sin `service_role`). Las mutaciones de cuenta que tocan `portfolios` y `portfolio_assets` no son una transacción SQL: si falla la sincronización de vínculos, la UI avisa y pide reintentar; el alta intenta revertir el portafolio creado. Para una garantía atómica habría que mover esa operación a una función RPC.
- En la Fase 4 el workspace completo vive en memoria del navegador y se lee con la clave pública + la sesión del usuario: **RLS sigue siendo la frontera de seguridad**. Los datos no se persisten en `localStorage` ni en otro almacén del cliente; se descartan al cerrar sesión o recargar. No hay Realtime: si otro dispositivo cambia datos, se verán al recargar o al llamar a `refreshWorkspace()` tras una mutación.
- La próxima fase natural: subida de capturas a `trade-images`, filtros y búsqueda del diario, importación CSV, etiquetas personalizadas y tamaño de posición con las reglas de cada cuenta.

---

<div align="center">
  <sub>Hecho para operar con calma. Registrar · Revisar · Ajustar.</sub>
</div>
