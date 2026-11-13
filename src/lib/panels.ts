import { z } from "zod";

export const PANEL_CATALOG = [
  { id: "progestor", name: "ProGestor", host: "progestor.net", available: true },
  { id: "sigma", name: "Sigma", host: null, available: false },
  { id: "koffice", name: "Koffice", host: null, available: false },
] as const;
export const panelLoginInput = z.object({ panelId: z.literal("progestor"), username: z.string().trim().min(1).max(120), password: z.string().min(1).max(256) }).strict();
export const panelPageInput = z.object({ page: z.number().int().min(1).max(100000), search: z.string().trim().max(120) }).strict();
export const PANEL_PAGE_SIZE = 25;
export type PanelCustomer = { id: string; username: string; expires: string; screens: string; status: string };
export const panelMigrationInput = z.object({ url: z.string().trim().url().max(2000) }).strict();
export type PanelMigrationCheck = { user: string; origin: string; screens: number; days: number; cost: number; message: string };
export type PanelMigrationResult = { id: string; user: string; cost: number; balance: number; message: string };
