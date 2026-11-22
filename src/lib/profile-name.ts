/** Shared rule: a usable account name has at least 2 visible characters (max 100). */
export function cleanProfileName(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const name = value.replace(/\s+/g, " ").trim().slice(0, 100);
  return name.length >= 2 ? name : null;
}
export function metadataName(meta: Record<string, unknown> | null | undefined): string | null {
  return cleanProfileName(meta?.["full_name"]) ?? cleanProfileName(meta?.["name"]) ?? cleanProfileName(meta?.["display_name"]);
}
