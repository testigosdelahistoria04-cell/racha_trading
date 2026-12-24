import { WorkspaceShell } from "@/components/providers/WorkspaceShell";

/**
 * Layout cliente-estático de las rutas privadas. No lee cookies, no valida
 * sesión en red y no consulta Supabase: el proxy protege la petición y el
 * WorkspaceProvider carga los datos una sola vez en el navegador.
 */
export default function ProtectedLayout({ children }: { children: React.ReactNode }) {
  return <WorkspaceShell>{children}</WorkspaceShell>;
}
