import { z } from "zod";
import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { announcementInput, areaInput, assertMaster, userFeatureInput, featureVisitInput, usageReportSchema } from "./admin";
import { panelTypeSettingInput } from "./panels";
import { DEFAULT_OFFICE_BRIDGE_URL, officeBridgeInput } from "./office-bridge";

export const getAdminAccess = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  if (error) throw new Error("Não foi possível verificar as permissões.");
  const settings = await context.supabase.from("admin_area_settings").select("area,enabled");
  if (settings.error) throw new Error("Não foi possível carregar as configurações.");
  const permissions = await context.supabase.from("admin_user_features").select("area,enabled").eq("user_id", context.userId);
  if (permissions.error) throw new Error("Não foi possível carregar as permissões individuais.");
  return { master: data?.role === "owner", settings: settings.data ?? [], permissions: permissions.data ?? [] };
});

export const getMasterDashboard = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [profiles, customers, devices, playlists, notices, settings, audit, permissions, report, systemSettings] = await Promise.all([
    supabaseAdmin.from("profiles").select("id,email,created_at,phone_verified_at", { count: "exact" }).order("created_at", { ascending: false }).limit(1000),
    supabaseAdmin.from("customers").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("devices").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("playlists").select("id", { count: "exact", head: true }),
    context.supabase.from("admin_announcements").select("id,title,body,image_url,published,created_at,updated_at").order("created_at", { ascending: false }).limit(200),
    context.supabase.from("admin_area_settings").select("area,enabled"),
    context.supabase.from("admin_audit").select("id,actor_id,action,resource,resource_id,created_at").order("created_at", { ascending: false }).limit(100),
    context.supabase.from("admin_user_features").select("user_id,area,enabled"),
    context.supabase.rpc("master_usage_report"),
    context.supabase.from("admin_system_settings").select("key,value"),
  ]);
  if ([profiles, customers, devices, playlists, notices, settings, audit, permissions, report, systemSettings].some((result) => result.error)) throw new Error("Não foi possível carregar o painel Master.");
  const usage = usageReportSchema.parse(report.data);
  return {
    counts: { accounts: profiles.count ?? 0, customers: customers.count ?? 0, devices: devices.count ?? 0, playlists: playlists.count ?? 0 },
    accounts: (profiles.data ?? []).map((account) => ({ id: account.id, email: account.email, createdAt: account.created_at, phoneVerified: !!account.phone_verified_at, ...usage.accounts.find((row) => row.id === account.id) })),
    notices: notices.data ?? [], settings: settings.data ?? [], audit: audit.data ?? [],
    permissions: permissions.data ?? [], usage,
    officeBridgeUrl: systemSettings.data?.find((row) => row.key === "office_bridge_url")?.value ?? DEFAULT_OFFICE_BRIDGE_URL,
  };
});

export const saveOfficeBridge = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth])
  .inputValidator((input) => officeBridgeInput.parse(input)).handler(async ({ context, data }) => {
    const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
    assertMaster(role.data, role.error);
    const result = await context.supabase.from("admin_system_settings").upsert({ key: "office_bridge_url", value: data.url, updated_by: context.userId });
    if (result.error) throw new Error("Não foi possível salvar a URL da ponte Office.");
    return { success: true };
  });

export const saveAnnouncement = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => announcementInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const payload = { title: data.title, body: data.body, published: data.published, ...(data.imagePath !== undefined ? { image_url: data.imagePath } : {}) };
  const result = data.id
    ? await context.supabase.from("admin_announcements").update(payload).eq("id", data.id).select("id").single()
    : await context.supabase.from("admin_announcements").insert({ ...payload, created_by: context.userId }).select("id").single();
  if (result.error) throw new Error("Não foi possível salvar o comunicado.");
  return { success: true };
});

export const deleteAnnouncement = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => z.object({ id: z.string().uuid() }).strict().parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const off = await context.supabase.from("admin_announcements").update({ published: false }).eq("id", data.id);
  if (off.error) throw new Error("Não foi possível desativar o comunicado.");
  const result = await context.supabase.from("admin_announcements").delete().eq("id", data.id);
  if (result.error) throw new Error("Não foi possível excluir o comunicado.");
  return { success: true };
});

export const saveAreaSetting = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => areaInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const result = await context.supabase.from("admin_area_settings").upsert({ ...data, updated_by: context.userId });
  if (result.error) throw new Error("Não foi possível salvar a configuração.");
  return { success: true };
});

export const getPublishedAnnouncements = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const result = await context.supabase.from("admin_announcements").select("id,title,body,image_url,created_at").eq("published", true).order("created_at", { ascending: false }).limit(50);
  if (result.error) throw new Error("Não foi possível carregar os comunicados.");
  const rows = result.data ?? [];
  const paths = rows.map((r) => r.image_url).filter((p): p is string => !!p);
  // Paths come only from published rows the caller can read; sign with the server client so storage needs no broad read rule.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const signed = paths.length ? await supabaseAdmin.storage.from("announcement-images").createSignedUrls(paths, 60 * 60 * 6) : { data: [] };
  const urls = new Map((signed.data ?? []).map((s) => [s.path, s.signedUrl]));
  return rows.map(({ image_url, ...r }) => ({ ...r, imageUrl: image_url ? urls.get(image_url) ?? null : null }));
});

export const savePanelTypeSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => panelTypeSettingInput.parse(input))
  .handler(async ({ context, data }) => {
    const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
    assertMaster(role.data, role.error);
    const result = await context.supabase.from("admin_area_settings").upsert({ ...data, updated_by: context.userId });
    if (result.error) throw new Error("Não foi possível salvar a disponibilidade do tipo de painel.");
    return { success: true };
  });

export const saveUserFeature = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => userFeatureInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  if (data.userId === context.userId) throw new Error("As permissões do Master não podem ser alteradas.");
  const result = data.enabled === null
    ? await context.supabase.from("admin_user_features").delete().eq("user_id", data.userId).eq("area", data.area)
    : await context.supabase.from("admin_user_features").upsert({ user_id: data.userId, area: data.area, enabled: data.enabled, updated_by: context.userId });
  if (result.error) throw new Error("Não foi possível salvar a permissão.");
  return { success: true };
});

export const recordFeatureVisit = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => featureVisitInput.parse(input)).handler(async ({ context, data }) => {
  const result = await context.supabase.rpc("record_feature_visit", { _area: data.area });
  if (result.error) throw new Error("Não foi possível registrar o acesso.");
  return { success: true };
});