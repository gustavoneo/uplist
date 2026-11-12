import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { announcementInput, areaInput, assertMaster } from "./admin";

export const getAdminAccess = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const { data, error } = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  if (error) throw new Error("Não foi possível verificar as permissões.");
  const settings = await context.supabase.from("admin_area_settings").select("area,enabled");
  if (settings.error) throw new Error("Não foi possível carregar as configurações.");
  return { master: data?.role === "master", settings: settings.data ?? [] };
});

export const getMasterDashboard = createServerFn({ method: "GET" }).middleware([requireSupabaseAuth]).handler(async ({ context }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const [profiles, customers, devices, playlists, notices, settings, audit] = await Promise.all([
    supabaseAdmin.from("profiles").select("id,email,created_at,phone_verified_at", { count: "exact" }).order("created_at", { ascending: false }).limit(1000),
    supabaseAdmin.from("customers").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("devices").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("playlists").select("id", { count: "exact", head: true }),
    context.supabase.from("admin_announcements").select("id,title,body,published,created_at,updated_at").order("created_at", { ascending: false }).limit(200),
    context.supabase.from("admin_area_settings").select("area,enabled"),
    context.supabase.from("admin_audit").select("id,actor_id,action,resource,resource_id,created_at").order("created_at", { ascending: false }).limit(100),
  ]);
  if ([profiles, customers, devices, playlists, notices, settings, audit].some((result) => result.error)) throw new Error("Não foi possível carregar o painel Master.");
  return {
    counts: { accounts: profiles.count ?? 0, customers: customers.count ?? 0, devices: devices.count ?? 0, playlists: playlists.count ?? 0 },
    accounts: (profiles.data ?? []).map((account) => ({ id: account.id, email: account.email, createdAt: account.created_at, phoneVerified: !!account.phone_verified_at })),
    notices: notices.data ?? [], settings: settings.data ?? [], audit: audit.data ?? [],
  };
});

export const saveAnnouncement = createServerFn({ method: "POST" }).middleware([requireSupabaseAuth]).inputValidator((input) => announcementInput.parse(input)).handler(async ({ context, data }) => {
  const role = await context.supabase.from("user_roles").select("role").eq("user_id", context.userId).maybeSingle();
  assertMaster(role.data, role.error);
  const payload = { title: data.title, body: data.body, published: data.published };
  const result = data.id
    ? await context.supabase.from("admin_announcements").update(payload).eq("id", data.id).select("id").single()
    : await context.supabase.from("admin_announcements").insert({ ...payload, created_by: context.userId }).select("id").single();
  if (result.error) throw new Error("Não foi possível salvar o comunicado.");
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
  const result = await context.supabase.from("admin_announcements").select("id,title,body").eq("published", true).order("created_at", { ascending: false }).limit(50);
  if (result.error) throw new Error("Não foi possível carregar os comunicados.");
  return result.data ?? [];
});