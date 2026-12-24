import test from "node:test";
import assert from "node:assert/strict";
import {
  CSV_HEADERS,
  buildCsvFilename,
  buildTradesCsv,
} from "../src/lib/csvExport.ts";

const sampleRow = {
  cuenta: "Cuenta Principal",
  fecha_operativa: "2026-12-24",
  simbolo: "XAUUSD",
  resultado_r: 0.5,
  rr_planificado: 0.5,
  etiqueta_ejecucion: "Plan perfecto",
  notas: "Entrada limpia con gestión A+",
  created_at: "2026-12-24T18:00:00.000Z",
};

test("CSV: BOM UTF-8, cabeceras, separador ; y CRLF", () => {
  const csv = buildTradesCsv([sampleRow]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.endsWith("\r\n"));

  const lines = csv.slice(1).trimEnd().split("\r\n");
  assert.equal(lines.length, 2);
  assert.equal(lines[0], CSV_HEADERS.join(";"));

  const cells = lines[1].split(";");
  assert.equal(cells.length, CSV_HEADERS.length);
  assert.deepEqual(cells.slice(0, 6), [
    "Cuenta Principal",
    "2026-12-24",
    "XAUUSD",
    "0.5000",
    "0.500",
    "Plan perfecto",
  ]);
  assert.equal(cells[6], "Entrada limpia con gestión A+");
  assert.equal(cells[7], "2026-12-24T18:00:00.000Z");
});

test("CSV: escapa comillas, saltos de línea y neutraliza fórmulas de texto", () => {
  const csv = buildTradesCsv([
    {
      ...sampleRow,
      cuenta: "=HYPERLINK(\"http://mal\")",
      simbolo: "+TEST",
      etiqueta_ejecucion: "-Error",
      notas: "Línea 1\nLínea 2 con \"comillas\" y ; punto y coma",
      resultado_r: -1,
      rr_planificado: 2,
    },
  ]);

  const body = csv.slice(1);
  assert.ok(body.includes("'=HYPERLINK(\"\"http://mal\"\")"), "La fórmula debe neutralizarse con comilla inicial");
  assert.ok(body.includes(";'+TEST;"));
  assert.ok(body.includes(";-1.0000;2.000;'-Error;"));
  assert.ok(body.includes('"Línea 1\nLínea 2 con ""comillas"" y ; punto y coma"'));
  // El BOM no se duplica ni se pierde.
  assert.equal(csv.split("\uFEFF").length, 2);
});

test("CSV: un dataset vacío sigue siendo un CSV válido con cabeceras", () => {
  const csv = buildTradesCsv([]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.equal(csv.slice(1), `${CSV_HEADERS.join(";")}\r\n`);
});

test("CSV: nombres de archivo estables, sin acentos ni caracteres problemáticos", () => {
  assert.equal(
    buildCsvFilename("cuenta", "2026-12-24", "Cuenta Ñandú / Fondo"),
    "racha_operaciones_cuenta-nandu-fondo_2026-12-24.csv",
  );
  assert.equal(
    buildCsvFilename("cuenta", "2026-12-24", null),
    "racha_operaciones_cuenta_2026-12-24.csv",
  );
  assert.equal(
    buildCsvFilename("todas", "2026-12-24", "ignorado"),
    "racha_operaciones_todas_las_cuentas_2026-12-24.csv",
  );
  assert.equal(
    buildCsvFilename("todas", "fecha-mala"),
    "racha_operaciones_todas_las_cuentas_export.csv",
  );
});
