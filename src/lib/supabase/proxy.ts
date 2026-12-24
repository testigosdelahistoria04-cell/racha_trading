import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabaseConfig } from "./config";

const PUBLIC_FILE_PATHS = new Set([
  "/favicon.ico",
  "/icon.svg",
  "/manifest.json",
  "/sw.js",
  "/offline.html",
  "/robots.txt",
  "/sitemap.xml",
]);

function isPublicFile(pathname: string): boolean {
  return (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons/") ||
    PUBLIC_FILE_PATHS.has(pathname)
  );
}

/** Copia las cookies y cabeceras de sesión a una respuesta de redirección. */
function redirectPreservingSession(url: URL, source: NextResponse): NextResponse {
  const redirect = NextResponse.redirect(url);

  source.cookies.getAll().forEach((cookie) => {
    redirect.cookies.set(cookie);
  });

  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = source.headers.get(header);
    if (value) redirect.headers.set(header, value);
  }

  return redirect;
}

/**
 * Refresca la sesión de Supabase y protege todas las rutas salvo /login.
 *
 * Se ejecuta en el proxy (antes del render). El layout protegido reutiliza
 * esta sesión ya validada con getSession() (sin otra petición de red) y RLS
 * protege cada fila en la base de datos.
 */
export async function updateSession(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  if (isPublicFile(pathname)) {
    return NextResponse.next();
  }

  const config = getSupabaseConfig();
  if (!config) {
    // Sin credenciales, el layout protegido redirige al login y el login
    // muestra el aviso de configuración. No hay sesión que refrescar.
    return NextResponse.next();
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });

        response = NextResponse.next({ request });

        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });

        Object.entries(headers).forEach(([key, value]) => {
          response.headers.set(key, value);
        });
      },
    },
  });

  let user = null;

  try {
    const { data, error } = await supabase.auth.getUser();
    if (!error) user = data.user;
  } catch {
    // Proyecto inaccesible o sin red: se trata como sesión no verificada.
    user = null;
  }

  const isLoginRoute = pathname === "/login";

  if (!user && !isLoginRoute) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";

    if (pathname !== "/") {
      loginUrl.searchParams.set("next", `${pathname}${search}`);
    }

    return redirectPreservingSession(loginUrl, response);
  }

  if (user && isLoginRoute) {
    const homeUrl = request.nextUrl.clone();
    homeUrl.pathname = "/";
    homeUrl.search = "";
    return redirectPreservingSession(homeUrl, response);
  }

  return response;
}
