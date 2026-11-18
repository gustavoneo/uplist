import { render, waitFor } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import type { ReactNode } from "react";
const m = vi.hoisted(() => ({ navigate: vi.fn(), license: {} as Record<string, unknown>, path: "/" }));
vi.mock("@tanstack/react-router", () => ({ createFileRoute: () => (options: object) => ({ ...options, useRouteContext: () => ({ user: { id: "master" } }) }), useLocation: () => m.path, Navigate: ({ to, replace }: { to: string; replace: boolean }) => { m.navigate({ to, replace }); return null; }, Outlet: () => <div>Management content</div>, Link: ({ children }: { children: ReactNode }) => <span>{children}</span> }));
vi.mock("@tanstack/react-query", () => ({ useQuery: ({ queryKey }: { queryKey: string[] }) => ({ data: queryKey[0] === "license" ? m.license : { master: { id: "master" } }, isLoading: false, isPending: false, isError: false }) }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/license.functions", () => ({ checkLicense: vi.fn() }));
vi.mock("@/lib/reseller.functions", () => ({ getResellerProfile: vi.fn() }));
vi.mock("@/components/NewAccountNotice", () => ({ NewAccountNotice: ({ children }: { children: ReactNode }) => children }));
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