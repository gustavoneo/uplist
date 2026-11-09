export const BRAND_LOGO_KEY = "brand-logo";
export const LOGO_MAX_BYTES = 200 * 1024;
const TYPES = ["image/png", "image/jpeg"];

/** Error message for an unusable logo file (wrong format), or null. Size is fixed automatically by prepareLogo. */
export function logoFileError(file: { type: string }): string | null {
  return TYPES.includes(file.type) ? null : "A logo precisa ser PNG ou JPG";
}

/** Bytes of a base64 data URL. */
export function dataUrlBytes(url: string): number {
  const b64 = url.slice(url.indexOf(",") + 1);
  return Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
}

/** Makes pixels connected to the border that match the border color transparent. */
export function removeBackground(d: Uint8ClampedArray, w: number, h: number, tol = 40) {
  const at = (i: number): [number, number, number, number] => [d[i * 4] ?? 0, d[i * 4 + 1] ?? 0, d[i * 4 + 2] ?? 0, d[i * 4 + 3] ?? 0];
  const corners = [0, w - 1, (h - 1) * w, h * w - 1].map(at);
  if (corners.every((c) => c[3] < 20)) return; // already transparent
  const bg = [0, 1, 2].map((k) => Math.round(corners.reduce((s, c) => s + (c[k] ?? 0), 0) / 4));
  const near = (i: number) => (d[i * 4 + 3] ?? 0) > 0 && Math.abs((d[i * 4] ?? 0) - (bg[0] ?? 0)) + Math.abs((d[i * 4 + 1] ?? 0) - (bg[1] ?? 0)) + Math.abs((d[i * 4 + 2] ?? 0) - (bg[2] ?? 0)) <= tol * 3;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || !near(i)) continue;
    seen[i] = 1; d[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
}

/** Browser only: transparent-background PNG data URL that fits LOGO_MAX_BYTES. */
export async function prepareLogo(file: File): Promise<string> {
  const img = await createImageBitmap(file);
  let side = Math.min(512, Math.max(img.width, img.height));
  for (let tries = 0; tries < 8; tries++) {
    const s = side / Math.max(img.width, img.height);
    const w = Math.max(1, Math.round(img.width * s)), h = Math.max(1, Math.round(img.height * s));
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const ctx = c.getContext("2d")!;
    ctx.drawImage(img, 0, 0, w, h);
    const data = ctx.getImageData(0, 0, w, h);
    removeBackground(data.data, w, h);
    ctx.putImageData(data, 0, 0);
    const url = c.toDataURL("image/png");
    if (dataUrlBytes(url) <= LOGO_MAX_BYTES) return url;
    side = Math.round(side * 0.75);
  }
  throw new Error("Não foi possível reduzir a logo para 200 KB");
}

export const BRANDING_KEY = "branding";
export type Branding = { name?: string; primary?: string; menu?: string; accent?: string; menuText?: string; cta?: string; radius?: string };

/** Ready-made themes the user can apply in one tap. */
export const THEME_PRESETS: { id: string; label: string; colors: Omit<Branding, "name"> }[] = [
  { id: "oceano", label: "Oceano", colors: { primary: "#0ea5e9", menu: "#0c1e3a", accent: "#22d3ee", cta: "#0284c7" } },
  { id: "esmeralda", label: "Esmeralda", colors: { primary: "#10b981", menu: "#062a22", accent: "#facc15", cta: "#059669" } },
  { id: "rubi", label: "Rubi", colors: { primary: "#e11d48", menu: "#2a0a14", accent: "#fb923c", cta: "#be123c" } },
  { id: "laranja", label: "Pôr do sol", colors: { primary: "#f97316", menu: "#2b1608", accent: "#fde047", cta: "#ea580c" } },
  { id: "roxo", label: "Neon", colors: { primary: "#a855f7", menu: "#1a0b2e", accent: "#22d3ee", cta: "#9333ea" } },
  { id: "ouro", label: "Ouro", colors: { primary: "#ca8a04", menu: "#1c1917", accent: "#fbbf24", cta: "#a16207" } },
  { id: "rosa", label: "Rosa", colors: { primary: "#ec4899", menu: "#2e0b1f", accent: "#f9a8d4", cta: "#db2777" } },
  { id: "grafite", label: "Grafite", colors: { primary: "#64748b", menu: "#0f172a", accent: "#38bdf8", cta: "#475569" } },
];

/** CSS variables to override for a user's colors (empty values keep the app defaults). */
export function brandingVars(b: Branding): Record<string, string> {
  const v: Record<string, string> = {};
  if (b.primary) Object.assign(v, { "--primary": b.primary, "--ring": b.primary, "--sidebar-primary": b.primary, "--sidebar-ring": b.primary });
  if (b.menu) Object.assign(v, { "--sidebar": b.menu, "--sidebar-accent": `color-mix(in oklab, ${b.menu} 80%, white)`, "--sidebar-border": `color-mix(in oklab, ${b.menu} 85%, white)`, "--gradient-sidebar": `linear-gradient(180deg, ${b.menu}, color-mix(in oklab, ${b.menu} 80%, black))` });
  if (b.accent) v["--highlight"] = b.accent;
  if (b.menuText) v["--sidebar-foreground"] = b.menuText;
  if (b.cta) v["--gradient-cta"] = `linear-gradient(90deg, ${b.cta}, color-mix(in oklab, ${b.cta} 75%, black))`;
  if (b.radius) v["--radius"] = b.radius;
  return v;
}
