/** Display-only split of a panel server name into icon, clean title and short tag.
 *  The original name stays untouched everywhere it is saved or sent. */
const EMOJI = /(?:\p{Regional_Indicator}{2}|\p{Extended_Pictographic}(?:\uFE0F|\u200D\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*)\uFE0F?/gu;

export function serverLabel(raw: string): { icon: string; title: string; tag: string } {
  const icon = raw.match(EMOJI)?.[0] ?? "";
  const tags: string[] = [];
  let title = raw.replace(/\(([^)]*)\)/g, (_, inner: string) => {
    const text = inner.replace(EMOJI, "").trim();
    if (!text) return " ";
    const screens = text.match(/(\d+)\s*telas?/i);
    tags.push(/servidor\s+novo|^novo$/i.test(text) ? "NOVO" : screens ? `${screens[1]} TELAS` : text.toUpperCase());
    return " ";
  });
  title = title.replace(EMOJI, " ").replace(/\uFE0F|\u200D/g, "").replace(/\s+/g, " ").trim();
  return { icon, title: title || raw.trim(), tag: tags.join(" · ") };
}
