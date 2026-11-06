export type PlayerFamily = "mkas" | "ibo" | "funplay" | "qplayer" | "generic";

export interface PlayerApp {
  id: string;
  name: string;
  family: PlayerFamily;
  portal: string;
  initials: string;
  hue: number; // used for the badge tint
  needsPin?: boolean;
}

export const PLAYER_APPS: PlayerApp[] = [
  { id: "9xtream", name: "9xTream", family: "mkas", portal: "https://9xtream4k.com", initials: "9X", hue: 20 },
  { id: "ibo", name: "IBO Player", family: "ibo", portal: "https://iboplayer.com", initials: "IB", hue: 250, needsPin: true },
  { id: "iboPro", name: "IBO Pro", family: "ibo", portal: "https://iboproapp.com", initials: "IP", hue: 280, needsPin: true },
  { id: "bob", name: "Bob Player", family: "ibo", portal: "https://bobplayer.com", initials: "BP", hue: 200, needsPin: true },
  { id: "funplay", name: "FunPlay", family: "funplay", portal: "https://funplays.app", initials: "FP", hue: 330 },
  { id: "qplayer", name: "QPlayer", family: "qplayer", portal: "https://qplayer.life", initials: "QP", hue: 160 },
  { id: "quick", name: "QuickPlayer", family: "qplayer", portal: "https://quickplayer.app", initials: "QK", hue: 130 },
  { id: "smartone", name: "SmartOne (manual)", family: "generic", portal: "https://smartone-iptv.com/plugin/check", initials: "S1", hue: 60 },
  { id: "duplecast", name: "Duplecast (manual)", family: "generic", portal: "https://duplecast.com/client", initials: "DC", hue: 100 },
];

export const getApp = (id: string) => PLAYER_APPS.find((a) => a.id === id) ?? PLAYER_APPS[0]!;
