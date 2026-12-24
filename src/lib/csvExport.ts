/** Exportación CSV de operaciones (respaldo ligero, sin imágenes). */

export type CsvExportRow = {
  cuenta: string;
  fecha_operativa: string;
  simbolo: string;
  resultado_r: number;
  rr_planificado: number;
  etiqueta_ejecucion: string | null;
  notas: string | null;
  created_at: string;
};

export const CSV_HEADERS = [
  "Cuenta",
  "Fecha operativa",
  "Activo",
  "Resultado (R)",
  "R:R planificado",
  "Etiqueta de ejecución",
  "Notas",
  "Creada (ISO)",
] as const;

/** Evita que un texto libre sea interpretado como fórmula al abrirlo en Excel/Sheets. */
function neutralizeFormula(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function escapeCell(value: string): string {
  return /[";\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

function decimalCell(value: number, decimals: number): string {
  if (!Number.isFinite(value)) return "";
  // Cuatro decimales para R y tres para el plan: suficiente para reconstruir el diario.
  return value.toFixed(decimals);
}

/**
 * Construye el CSV con BOM UTF-8, separador `;` y CRLF (cómodo en Excel es-CO).
 * Las celdas de texto con `;`, comillas o saltos de línea se entrecomillan.
 */
export function buildTradesCsv(rows: readonly CsvExportRow[]): string {
  const header = CSV_HEADERS.map((cell) => escapeCell(cell)).join(";");
  const body = rows.map((row) =>
    [
      neutralizeFormula(row.cuenta ?? ""),
      row.fecha_operativa ?? "",
      neutralizeFormula(row.simbolo ?? ""),
      decimalCell(Number(row.resultado_r), 4),
      decimalCell(Number(row.rr_planificado), 3),
      neutralizeFormula(row.etiqueta_ejecucion ?? ""),
      neutralizeFormula(row.notas ?? ""),
      neutralizeFormula(row.created_at ?? ""),
    ]
      .map((cell) => escapeCell(cell))
      .join(";"),
  );

  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}

function slugify(value: string): string {
  const clean = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase()
    .slice(0, 42);

  return clean || "cuenta";
}

/** Nombre de archivo estable, con fecha de Bogotá (YYYY-MM-DD). */
export function buildCsvFilename(
  scope: "cuenta" | "todas",
  bogotaDate: string,
  accountName?: string | null,
): string {
  const datePart = /^\d{4}-\d{2}-\d{2}$/.test(bogotaDate) ? bogotaDate : "export";
  if (scope === "cuenta") {
    return `racha_operaciones_${slugify(accountName ?? "cuenta")}_${datePart}.csv`;
  }
  return `racha_operaciones_todas_las_cuentas_${datePart}.csv`;
}
