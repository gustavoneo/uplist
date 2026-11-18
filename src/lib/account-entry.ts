/** Commercial identity is server-resolved; this chooses a destination, never grants access. */
export function accountEntryPath(profile: { master: unknown; reseller?: boolean; pendingInvites?: number } | null | undefined) {
  return profile?.master || (!profile?.reseller && (profile?.pendingInvites ?? 0) > 0) ? "/revenda" as const : "/" as const;
}

export function showResaleNavigation(profile: { master: unknown; reseller?: boolean; pendingInvites?: number } | null | undefined) {
  return !!profile && (!!profile.master || (!profile.reseller && (profile.pendingInvites ?? 0) > 0));
}