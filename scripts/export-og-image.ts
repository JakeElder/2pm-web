import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";

export const OG_IMAGE_WIDTH = 1200;
export const OG_IMAGE_HEIGHT = 630;
export const OG_DOT_RADIUS = 1.5;
export const OG_DOT_PITCH = 6;
export const OG_DOT_OPACITY = 0.4;
export const OG_WORDMARK_HEIGHT = 88;
export const OG_WEBP_QUALITY = 95;

const WORDMARK_VIEWBOX_WIDTH = 1627;
const WORDMARK_VIEWBOX_HEIGHT = 624;
const JPEG_OUTPUT_PATH = resolve("src/assets/og/2pm-og-v1.jpg");
const WEBP_OUTPUT_PATH = resolve("src/assets/og/2pm-og-v1.webp");
const LOGO_PATH = resolve("src/components/ui/Logo/Logo.tsx");

const run = (command: string, args: string[]) => {
  const result = spawnSync(command, args, { stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} exited with status ${result.status}`);
  }
};

const logoSource = await Bun.file(LOGO_PATH).text();
const wordmark = logoSource.match(/const LOGO_PATH =\s*"([^"]+)"/)?.[1];
if (!wordmark) {
  throw new Error("Unable to read the 2PM wordmark path");
}

const scale = OG_WORDMARK_HEIGHT / WORDMARK_VIEWBOX_HEIGHT;
const wordmarkWidth = WORDMARK_VIEWBOX_WIDTH * scale;
const wordmarkX = (OG_IMAGE_WIDTH - wordmarkWidth) / 2;
const wordmarkY = (OG_IMAGE_HEIGHT - OG_WORDMARK_HEIGHT) / 2;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_IMAGE_WIDTH}" height="${OG_IMAGE_HEIGHT}" viewBox="0 0 ${OG_IMAGE_WIDTH} ${OG_IMAGE_HEIGHT}">
  <defs>
    <pattern id="dots" width="${OG_DOT_PITCH}" height="${OG_DOT_PITCH}" patternUnits="userSpaceOnUse">
      <circle cx="${OG_DOT_PITCH / 2}" cy="${OG_DOT_PITCH / 2}" r="${OG_DOT_RADIUS}" fill="#eff0f1" />
    </pattern>
  </defs>
  <rect width="100%" height="100%" fill="#ffffff" />
  <rect width="100%" height="100%" fill="url(#dots)" opacity="${OG_DOT_OPACITY}" />
  <g transform="translate(${wordmarkX} ${wordmarkY + OG_WORDMARK_HEIGHT}) scale(${scale})">
    <path d="${wordmark}" fill="#52555c" />
  </g>
</svg>`;

const temporaryDirectory = mkdtempSync(join(tmpdir(), "2pm-og-"));
const svgPath = join(temporaryDirectory, "og.svg");
const masterPath = join(temporaryDirectory, "master.png");

try {
  await Bun.write(svgPath, svg);
  run("rsvg-convert", [
    "--format",
    "png",
    "--width",
    String(OG_IMAGE_WIDTH),
    "--height",
    String(OG_IMAGE_HEIGHT),
    "--output",
    masterPath,
    svgPath,
  ]);

  mkdirSync(dirname(WEBP_OUTPUT_PATH), { recursive: true });
  run("magick", [
    masterPath,
    "-strip",
    "-sampling-factor",
    "4:2:0",
    "-quality",
    "88",
    JPEG_OUTPUT_PATH,
  ]);
  run("magick", [
    masterPath,
    "-strip",
    "-define",
    "webp:method=6",
    "-define",
    "webp:use-sharp-yuv=true",
    "-quality",
    String(OG_WEBP_QUALITY),
    WEBP_OUTPUT_PATH,
  ]);
  console.log(`${JPEG_OUTPUT_PATH} (${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT})`);
  console.log(`${WEBP_OUTPUT_PATH} (${OG_IMAGE_WIDTH}x${OG_IMAGE_HEIGHT})`);
} finally {
  rmSync(temporaryDirectory, { recursive: true, force: true });
}
