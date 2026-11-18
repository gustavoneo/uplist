/** Commercial identity is server-resolved; this chooses a destination, never grants access. */
export function accountEntryPath(profile: { master: unknown } | null | undefined) {
  return profile?.master ? "/revenda" as const : "/" as const;
}