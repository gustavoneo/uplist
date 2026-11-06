export const CLIENTS_KEY = "toolpro.clients";

export interface Playlist { id: string; name: string; url: string; pin?: string | undefined; locked?: boolean | undefined; status: "active" | "protected" | "expired" }

export interface Client {
  id: string;
  name: string;
  whatsapp?: string | undefined;
  notes?: string | undefined;
  appId: string;
  mac: string;
  key: string;
  lastAccess: number;
  playlists: Playlist[];
}
