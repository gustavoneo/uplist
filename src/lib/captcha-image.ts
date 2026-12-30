/**
 * Cleans portal SVG captchas (e.g. svg-captcha used by IBO/Bob/King4K):
 * - Strips crossing noise strokes (`<path ... fill="none">` and `<line>`) when filled glyph paths exist
 * - Converts glyph fills to high-contrast `#111111` on pure `#ffffff`
 * - Uses a compact 2x canvas scale so the PNG is fast to encode, upload, and OCR.
 */
export function prepareCaptchaSvg(svg: string): { svg: string; width: number; height: number } {
  const vb = /viewBox="([\d.\s,-]+)"/.exec(svg)?.[1]?.trim().split(/[\s,]+/).map(Number) ?? [0, 0, 150, 50];
  const w = Number.isFinite(vb[2]) && vb[2]! > 0 ? vb[2]! : 150;
  const h = (Number.isFinite(vb[3]) && vb[3]! > 0 ? vb[3]! : 50) + 12;
  const scale = 2;
  const outW = Math.round(w * scale);
  const outH = Math.round(h * scale);

  const pathTags = svg.match(/<path\b[^>]*\/?>/gi) ?? [];
  const isNoFill = (tag: string) => /\bfill\s*=\s*["']none["']/i.test(tag) || /\bfill\s*:\s*none\b/i.test(tag);
  const filledGlyphPaths = pathTags.filter((tag) => !isNoFill(tag));

  let cleaned = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<svg\b[^>]*>/i, `<svg xmlns="http://www.w3.org/2000/svg" width="${outW}" height="${outH}" viewBox="0 0 ${w} ${h}">`)
    .replace(/<rect\b[^>]*width="100%"[^>]*\/?>/i, `<rect width="${w}" height="${h}" fill="#ffffff"/>`);

  // Only strip noise lines when we are certain characters are drawn as filled <path> glyphs (svg-captcha pattern).
  if (filledGlyphPaths.length >= 2) {
    cleaned = cleaned
      .replace(/<line\b[^>]*\/?>/gi, "")
      .replace(/<path\b[^>]*\/?>/gi, (tag) => {
        if (isNoFill(tag)) return "";
        // Force high-contrast dark fill so pastel glyphs are read accurately on the first try.
        if (/\bfill\s*=\s*["'][^"']*["']/i.test(tag)) {
          return tag.replace(/\bfill\s*=\s*["'][^"']*["']/i, 'fill="#111111"');
        }
        return tag.replace(/<path\b/i, '<path fill="#111111"');
      });
  } else {
    // Fallback for text-based SVGs: keep strokes intact and darken text elements.
    cleaned = cleaned.replace(/<text\b([^>]*)>/gi, (m, attrs: string) => {
      if (/\bfill\s*=\s*["'][^"']*["']/i.test(attrs)) {
        return `<text${attrs.replace(/\bfill\s*=\s*["'][^"']*["']/i, 'fill="#111111"')}>`;
      }
      return m;
    });
  }

  return { svg: cleaned, width: outW, height: outH };
}

/** Browser-only: turns the portal's SVG code image into a fast, high-contrast PNG for OCR. */
export async function captchaPng(svg: string): Promise<string> {
  const { svg: prepared, width, height } = prepareCaptchaSvg(svg);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(prepared)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0, width, height);
  return c.toDataURL("image/png");
}
