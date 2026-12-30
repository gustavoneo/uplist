import { render, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";
const m = vi.hoisted(() => ({ navigate: vi.fn(), license: {} as Record<string, unknown>, path: "/", getUser: vi.fn(), claim: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser: m.getUser, signOut: vi.fn() } } }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ ...options, useRouteContext: () => ({ user: { id: "master" } }) }), useLocation: () => m.path, Navigate: ({ to, replace }: { to: string; replace: boolean }) => { m.navigate({ to, replace }); return null; }, Outlet: () => <div>Management content</div>, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@tanstack/react-query", () => ({ useQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: queryKey[0] === "license" ? m.license : { master: { id: "master" } }, isLoading: false, isPending: false, isError: false }) }));
vi.mock("@tanstack/react-start", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@tanstack/react-start")>();
  return { ...actual, useServerFn: (fn: unknown) => fn };
});
vi.mock("@/components/NameGate", () => ({ NameGate: () => null }));
vi.mock("@/components/ContactPhoneGate", () => ({ ContactPhoneGate: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/lib/license.functions", () => ({ checkLicense: vi.fn() }));
vi.mock("@/lib/reseller.functions", () => ({ getResellerProfile: vi.fn(), claimReferral: m.claim }));
vi.mock("@/components/NewAccountNotice", () => ({ NewAccountNotice: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/NotificationCenter", () => ({ NotificationProvider: ({ children }: { children: ReactNode }) => children, NotificationBell: () => null }));
vi.mock("@/components/AdministrativeAccess", () => ({ AdministrativeAccess: ({ children }: { children: ReactNode }) => children, useAdministrativeAccess: () => ({ master: false, settings: [], permissions: [] }), AdmittedPanelRecovery: ({ children }: { children: ReactNode }) => children, CommonAreaContent: ({ children }: { children: ReactNode }) => children, PublishedAnnouncements: () => null }));
vi.mock("@/hooks/use-login-backup", () => ({ useLoginBackup: vi.fn() }));
vi.mock("@/components/AppShell", () => ({ AppShell: () => null }));
vi.mock("@/components/MySubscription", () => ({ MySubscription: () => null }));
vi.mock("@/components/AppearanceToggle", () => ({ AppearanceToggle: () => null }));
vi.mock("@/components/PhoneVerificationGate", () => ({ PhoneVerificationGate: () => null }));
vi.mock("@/components/LicenseWarning", () => ({ LicenseWarning: () => null }));
import { Route } from "./route";
const Page = (Route as unknown as { component: () => React.JSX.Element }).component;
it.each(["/", "/clientes", "/backups"])("active Master can open app page %s", (path) => {
  m.navigate.mockClear(); m.path = path;
  m.license = { model: "commercial_master", scope: "app", valid: true, allowed: true, plan_name: "UpList Start" };
  render(<Page />);
  expect(m.navigate).not.toHaveBeenCalled();
});
const enter = (Route as unknown as { beforeLoad: (input: { location: { searchStr: string } }) => Promise<unknown> }).beforeLoad;
it("claims the Master referral on Google root return before rendering the license gate", async () => {
  localStorage.clear(); localStorage.setItem("uplist-referral", "master123");
  m.getUser.mockResolvedValue({ data: { user: { id: "new-google-client" } } });
  let finish: ((value: { linked: boolean }) => void) | undefined;
  m.claim.mockImplementation(() => new Promise((resolve) => { finish = resolve; }));
  let entered = false;
  const pending = enter({ location: { searchStr: "" } }).then(() => { entered = true; });
  await waitFor(() => expect(m.claim).toHaveBeenCalledWith({ data: { code: "master123" } }));
  expect(entered).toBe(false);
  finish?.({ linked: true });
  await pending;
  expect(entered).toBe(true);
  expect(localStorage.getItem("uplist-referral")).toBeNull();
});
it("captures a signed-out root referral before redirecting to auth", async () => {
  localStorage.clear(); m.getUser.mockResolvedValue({ data: { user: null } });
  await expect(enter({ location: { searchStr: "?ref=master123" } })).rejects.toThrow();
  expect(localStorage.getItem("uplist-referral")).toBe("master123");
});
it.each(["/", "/clientes", "/backups"])("Master opening %s goes directly to its panel", async (path) => {
  m.navigate.mockClear(); m.path = path;
  m.license = { model: "commercial_master", scope: "management", valid: true, allowed: true };
  render(<Page />);
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
});
it("suspended Master still reaches the read-only panel rather than an intermediate screen", async () => {
  m.navigate.mockClear(); m.path = "/";
  m.license = { model: "commercial_master", scope: "management", valid: false, status: "suspended" };
  render(<Page />);
  await waitFor(() => expect(m.navigate).toHaveBeenCalledWith({ to: "/revenda", replace: true }));
});