import { describe, expect, it } from "vitest";
import { replicationTargets } from "./replication";
import type { Client } from "./clients";

const device = (over: Partial<Client>): Client => ({
  id: crypto.randomUUID(),
  name: "TV",
  appId: "ibo-pro",
  mac: "AA:BB:CC:DD:EE:FF",
  key: "",
  lastAccess: Date.now(),
  playlists: [],
  ...over,
});

describe("replicationTargets", () => {
  it("só lista outros aparelhos do mesmo cliente (mesmo WhatsApp)", () => {
    const gustavoSala = device({ name: "TV Sala", whatsapp: "88999990000" });
    const gustavoQuarto = device({ name: "TV Quarto", whatsapp: "88999990000" });
    const fernando = device({ name: "TV Fernando", whatsapp: "11988887777" });
    const targets = replicationTargets([gustavoSala, gustavoQuarto, fernando], gustavoSala);
    expect(targets.map((c) => c.name)).toEqual(["TV Quarto"]);
  });

  it("não mistura clientes sem WhatsApp nem aparelhos de ativação manual", () => {
    const semZapA = device({ name: "A" });
    const semZapB = device({ name: "B" });
    const manual = device({ name: "M", appId: "iptv-duplex-play", whatsapp: semZapA.whatsapp });
    expect(replicationTargets([semZapA, semZapB, manual], semZapA)).toEqual([]);
  });

  it("sem aparelho conectado não há alvos", () => {
    expect(replicationTargets([device({})], null)).toEqual([]);
  });
});
