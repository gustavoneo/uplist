/** Browser-only: turns the portal's SVG code image into a clear PNG (white background, full drawing visible). */
export async function captchaPng(svg: string): Promise<string> {
  const vb = /viewBox="([\d.\s,-]+)"/.exec(svg)?.[1]?.split(/[\s,]+/).map(Number) ?? [0, 0, 150, 50];
  const w = vb[2] ?? 150, h = (vb[3] ?? 50) + 20;
  const fixed = svg
    .replace(/<svg\b[^>]*>/, `<svg xmlns="http://www.w3.org/2000/svg" width="${w * 3}" height="${h * 3}" viewBox="0 0 ${w} ${h}">`)
    .replace(/<rect width="100%" height="100%" fill="[^"]*"\s*\/>/, `<rect width="${w}" height="${h}" fill="#fff"/>`);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(fixed)}`;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = w * 3; c.height = h * 3;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
  ctx.drawImage(img, 0, 0);
  return c.toDataURL("image/png");
}
