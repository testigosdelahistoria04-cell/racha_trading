/**
 * Genera los iconos de la PWA y los favicons a partir de una única geometría.
 * Uso: npm run icons   (requiere la dependencia de desarrollo `sharp`)
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const iconsDir = path.join(root, "public", "icons");
const appDir = path.join(root, "src", "app");

const BAR_COLORS = {
  short: "#49C386",
  mid: "#7CE7AB",
  tall: "#A9F6C9",
  dot: "#F1CE87",
};

/**
 * Marca vectorial. `scale` y `center` permiten colocarla dentro de cada lienzo.
 * La geometría es la misma del componente BrandMark (viewBox 48 × 48).
 */
function markGroup({ scale, centerX = 256, centerY = 260 }) {
  const s = scale;
  const tx = centerX - 24.125 * s;
  const ty = centerY - 22.1 * s;

  return `
    <g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s})">
      <rect x="11" y="27" width="7.25" height="11" rx="3" fill="${BAR_COLORS.short}" />
      <rect x="20.5" y="20" width="7.25" height="18" rx="3" fill="${BAR_COLORS.mid}" />
      <rect x="30" y="11.5" width="7.25" height="26.5" rx="3" fill="${BAR_COLORS.tall}" />
      <circle cx="33.6" cy="8" r="1.8" fill="${BAR_COLORS.dot}" />
    </g>`;
}

function defs() {
  return `
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#10241A" />
        <stop offset="0.55" stop-color="#0A1510" />
        <stop offset="1" stop-color="#050A07" />
      </linearGradient>
      <radialGradient id="glow" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#56CE94" stop-opacity="0.30" />
        <stop offset="1" stop-color="#56CE94" stop-opacity="0" />
      </radialGradient>
      <radialGradient id="floor" cx="0.5" cy="0.5" r="0.5">
        <stop offset="0" stop-color="#84EFB3" stop-opacity="0.22" />
        <stop offset="1" stop-color="#84EFB3" stop-opacity="0" />
      </radialGradient>
    </defs>`;
}

/** Icono «any»: squircle con transparencia en las esquinas. */
function roundedIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    ${defs()}
    <rect x="8" y="8" width="496" height="496" rx="138" fill="url(#bg)" />
    <circle cx="366" cy="140" r="188" fill="url(#glow)" />
    <ellipse cx="252" cy="424" rx="165" ry="30" fill="url(#floor)" />
    <rect x="8" y="8" width="496" height="496" rx="138" fill="none" stroke="#A9F6C9" stroke-opacity="0.18" stroke-width="3" />
    <rect x="9.5" y="9.5" width="493" height="493" rx="136.5" fill="none" stroke="#000000" stroke-opacity="0.28" stroke-width="3" />
    ${markGroup({ scale: 8.35, centerX: 256, centerY: 258 })}
  </svg>`;
}

/** Icono maskable: fondo a sangre y marca dentro de la zona segura (80 %). */
function maskableIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512">
    ${defs()}
    <rect width="512" height="512" fill="#07100B" />
    <rect width="512" height="512" fill="url(#bg)" />
    <circle cx="366" cy="128" r="200" fill="url(#glow)" />
    <circle cx="256" cy="256" r="238" fill="none" stroke="#A9F6C9" stroke-opacity="0.07" stroke-width="2" />
    <ellipse cx="252" cy="410" rx="142" ry="26" fill="url(#floor)" />
    ${markGroup({ scale: 7.25, centerX: 256, centerY: 256 })}
  </svg>`;
}

/** Icono para iOS: cuadrado opaco; el sistema aplica la máscara. */
function appleIconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 512 512">
    ${defs()}
    <rect width="512" height="512" fill="#07100B" />
    <rect width="512" height="512" fill="url(#bg)" />
    <circle cx="366" cy="140" r="205" fill="url(#glow)" />
    <ellipse cx="252" cy="424" rx="165" ry="30" fill="url(#floor)" />
    ${markGroup({ scale: 8.35, centerX: 256, centerY: 258 })}
  </svg>`;
}

/** Favicon compacto: más contraste y marca grande para tamaños pequeños. */
function faviconSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#11271C" />
        <stop offset="1" stop-color="#07100B" />
      </linearGradient>
    </defs>
    <rect x="2" y="2" width="60" height="60" rx="17" fill="url(#bg)" />
    <rect x="2" y="2" width="60" height="60" rx="17" fill="none" stroke="#A9F6C9" stroke-opacity="0.2" stroke-width="1.5" />
    ${markGroup({ scale: 1.5, centerX: 32, centerY: 32 })}
  </svg>`;
}

async function renderPng(svg, size, target) {
  await sharp(Buffer.from(svg)).resize(size, size).png({ compressionLevel: 9 }).toFile(target);
}

/** Empaqueta un PNG dentro de un .ico (formato aceptado por navegadores modernos). */
function pngToIco(png) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reservado
  header.writeUInt16LE(1, 2); // tipo: icono
  header.writeUInt16LE(1, 4); // nº de imágenes

  const entry = Buffer.alloc(16);
  entry[0] = 32; // ancho
  entry[1] = 32; // alto
  entry[2] = 0; // colores de paleta
  entry[3] = 0; // reservado
  entry.writeUInt16LE(1, 4); // planos
  entry.writeUInt16LE(32, 6); // bits por píxel
  entry.writeUInt32LE(png.length, 8); // tamaño de los datos
  entry.writeUInt32LE(22, 12); // desplazamiento de los datos

  return Buffer.concat([header, entry, png]);
}

async function main() {
  await mkdir(iconsDir, { recursive: true });
  await mkdir(appDir, { recursive: true });

  const rounded = roundedIconSvg();
  const maskable = maskableIconSvg();
  const apple = appleIconSvg();

  await writeFile(path.join(iconsDir, "icon.svg"), rounded, "utf8");
  await writeFile(path.join(appDir, "icon.svg"), rounded, "utf8");

  await renderPng(rounded, 192, path.join(iconsDir, "icon-192.png"));
  await renderPng(rounded, 512, path.join(iconsDir, "icon-512.png"));
  await renderPng(maskable, 192, path.join(iconsDir, "maskable-192.png"));
  await renderPng(maskable, 512, path.join(iconsDir, "maskable-512.png"));
  await renderPng(apple, 180, path.join(iconsDir, "apple-touch-icon.png"));

  const faviconPng = await sharp(Buffer.from(faviconSvg())).resize(32, 32).png().toBuffer();
  const faviconPng16 = await sharp(Buffer.from(faviconSvg())).resize(16, 16).png().toBuffer();
  await writeFile(path.join(appDir, "favicon.ico"), pngToIco(faviconPng));
  await renderPng(faviconSvg(), 192, path.join(iconsDir, "favicon-192.png"));
  await writeFile(path.join(iconsDir, "favicon-16.png"), faviconPng16);

  console.log("Iconos generados en public/icons y src/app (icon.svg, favicon.ico).");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
