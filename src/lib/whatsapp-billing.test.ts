import { describe, expect, it, vi } from "vitest";
import {
  brtDateKey,
  brtHour,
  composeBillingMessage,
  daysUntilDueBrt,
  fillTemplateVariables,
  handledToday,
  normalizeBrPhone,
  parseReminderDaysInput,
  templateKeyForDays,
} from "./whatsapp-billing";
import { isPublicHttpsUrl, sendWhatsAppWithFallback } from "./evolution.server";

describe("normalizeBrPhone (DDD + 8 ou 9 dígitos)", () => {
  it("aceita número com DDD + 8 dígitos sem bloquear", () => {
    expect(normalizeBrPhone("(62) 9958-9616")).toBe("556299589616");
    expect(normalizeBrPhone("6299589616")).toBe("556299589616");
    expect(normalizeBrPhone("+55 62 9958-9616")).toBe("556299589616");
  });

  it("aceita número com DDD + 9 dígitos com ou sem DDI 55", () => {
    expect(normalizeBrPhone("(13) 99777-2698")).toBe("5513997772698");
    expect(normalizeBrPhone("5513997772698")).toBe("5513997772698");
    expect(normalizeBrPhone("013997772698")).toBe("5513997772698");
  });

  it("retorna null para números vazios ou inválidos", () => {
    expect(normalizeBrPhone("")).toBeNull();
    expect(normalizeBrPhone(null)).toBeNull();
    expect(normalizeBrPhone("123456789")).toBeNull();
    expect(normalizeBrPhone("551199999999999")).toBeNull();
  });
});

describe("fillTemplateVariables", () => {
  it("substitui todas as variáveis e limita {dias} ao mínimo 0", () => {
    const result = fillTemplateVariables(
      "Olá {cliente}, sistema {sistema}, plano {plano}, valor {valor}, vence {vencimento}, faltam {dias} dia(s): {link}",
      {
        cliente: "julio batista",
        sistema: "UpList",
        plano: "UpLIST Start",
        valorCents: 2990,
        vencimento: "15/01/2027",
        dias: -2,
        link: "https://app.uplist.com.br/assinatura",
      },
    );

    expect(result).toContain("Olá Julio");
    expect(result).toContain("sistema UpList");
    expect(result).toContain("plano UpLIST Start");
    expect(result).toContain("R$");
    expect(result).toContain("29,90");
    expect(result).toContain("vence 15/01/2027");
    expect(result).toContain("faltam 0 dia(s)");
    expect(result).toContain("https://app.uplist.com.br/assinatura");
  });
});

describe("composeBillingMessage", () => {
  const vars = {
    cliente: "Daytec Suporte",
    sistema: "UpList",
    plano: "UpLIST Pro",
    valorCents: 5990,
    vencimento: "13/01/2027",
    dias: 2,
    link: "https://app.uplist.com.br/assinatura",
  };

  it("garante inclusão obrigatória do link e destaque do botão mesmo se o admin apagar {link}", () => {
    const composed = composeBillingMessage({
      templateKey: "before",
      template: {
        text: "Olá {cliente}, seu plano {plano} vence em {dias} dias.",
        button: "Renove Agora 🔥",
      },
      vars,
    });

    expect(composed.linkText).toContain("*Renove Agora 🔥*\nhttps://app.uplist.com.br/assinatura");
    expect(composed.buttonDescription).not.toContain(vars.link);
    expect(composed.buttonLabel).toBe("Renove Agora 🔥");
    expect(composed.buttonUrl).toBe(vars.link);
  });

  it("remove URL duplicada da descrição no modo botão quando {link} está presente", () => {
    const composed = composeBillingMessage({
      templateKey: "today",
      template: {
        text: "Olá {cliente}, renove agora:\n{link}",
        button: "Pagar via Pix",
      },
      vars,
    });

    expect(composed.linkText).toContain("*Pagar via Pix*\nhttps://app.uplist.com.br/assinatura");
    expect(composed.buttonDescription).not.toContain(vars.link);
    expect(composed.buttonDescription).toContain("Olá Daytec");
  });

  it("não força link nem botão no modelo de confirmação (renewed)", () => {
    const composed = composeBillingMessage({
      templateKey: "renewed",
      template: {
        text: "Pagamento confirmado para {cliente} até {vencimento}!",
        button: "Ignorado",
      },
      vars,
    });

    expect(composed.linkText).toBe("Pagamento confirmado para Daytec até 13/01/2027!");
    expect(composed.linkText).not.toContain(vars.link);
  });
});

describe("handledToday (controle de tentativas e offline)", () => {
  it("marca como tratado quando já houve envio automático ou skip hoje", () => {
    expect(handledToday([{ mode: "auto", status: "sent" }], 3)).toBe(true);
    expect(handledToday([{ mode: "auto", status: "skipped" }], 3)).toBe(true);
  });

  it("respeita limite máximo de tentativas em caso de falha", () => {
    expect(
      handledToday(
        [
          { mode: "auto", status: "failed" },
          { mode: "auto", status: "failed" },
        ],
        3,
      ),
    ).toBe(false);

    expect(
      handledToday(
        [
          { mode: "auto", status: "failed" },
          { mode: "auto", status: "failed" },
          { mode: "auto", status: "failed" },
        ],
        3,
      ),
    ).toBe(true);
  });

  it("nunca queima tentativas quando a instância estava offline nem conta envios manuais", () => {
    expect(
      handledToday(
        [
          { mode: "auto", status: "offline" },
          { mode: "auto", status: "offline" },
          { mode: "auto", status: "offline" },
          { mode: "auto", status: "offline" },
          { mode: "manual", status: "sent" },
        ],
        3,
      ),
    ).toBe(false);
  });
});

describe("Cálculo de dias no fuso de Brasília (America/Sao_Paulo, UTC-3)", () => {
  it("calcula dia 0 corretamente mesmo após meia-noite UTC (22:30 BRT)", () => {
    // 2027-01-14T01:30:00Z = 2027-01-13 22:30 BRT
    const nowBrtLateEvening = new Date("2027-01-14T01:30:00.000Z");
    expect(brtDateKey(nowBrtLateEvening)).toBe("2027-01-13");
    expect(brtHour(nowBrtLateEvening)).toBe(22);

    // Vencimento 2027-01-13T15:00:00Z = 2027-01-13 12:00 BRT -> mesmo dia (0)
    expect(daysUntilDueBrt("2027-01-13T15:00:00.000Z", nowBrtLateEvening)).toBe(0);
    // Vencimento 2027-01-15T12:00:00Z -> +2 dias
    expect(daysUntilDueBrt("2027-01-15T12:00:00.000Z", nowBrtLateEvening)).toBe(2);
    // Vencimento 2027-01-12T12:00:00Z -> -1 dia
    expect(daysUntilDueBrt("2027-01-12T12:00:00.000Z", nowBrtLateEvening)).toBe(-1);

    expect(templateKeyForDays(3)).toBe("before");
    expect(templateKeyForDays(0)).toBe("today");
    expect(templateKeyForDays(-1)).toBe("expired");
  });

  it("faz parse e ordenação decrescente da lista de dias de lembrete", () => {
    expect(parseReminderDaysInput("1, 3, -1, 0, 2, 3")).toEqual([3, 2, 1, 0, -1]);
  });
});

describe("sendWhatsAppWithFallback (fallback automático botão -> link e proteção contra base64)", () => {
  const sampleDataUri = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

  it("bloqueia data: base64 em thumbnailUrl e aceita somente HTTPS público", () => {
    expect(isPublicHttpsUrl(sampleDataUri)).toBeNull();
    expect(isPublicHttpsUrl("http://inseguro.com/img.png")).toBeNull();
    expect(isPublicHttpsUrl("https://app.uplist.com.br/api/public/whatsapp-media?key=before")).toBe(
      "https://app.uplist.com.br/api/public/whatsapp-media?key=before",
    );
  });

  it("faz fallback automático para modo link (imagem + legenda) quando sendButtons falha", async () => {
    const sendButtons = vi.fn().mockRejectedValue(new Error("401 device_removed"));
    const sendMedia = vi.fn().mockResolvedValue(undefined);
    const sendText = vi.fn().mockResolvedValue(undefined);

    const result = await sendWhatsAppWithFallback(
      {
        phone: "(13) 99777-2698",
        sendStyle: "botao",
        linkText: "Olá Daytec!\n\n*Renove Agora 🔥*\nhttps://app.uplist.com.br/assinatura",
        image: sampleDataUri,
        publicThumbnailUrl: sampleDataUri, // deve ser filtrado para null
        buttonDescription: "Olá Daytec!",
        buttonText: "Renove Agora 🔥",
        buttonUrl: "https://app.uplist.com.br/assinatura",
      },
      { sendButtons, sendMedia, sendText },
    );

    expect(sendButtons).toHaveBeenCalledTimes(1);
    expect(sendButtons.mock.calls[0]?.[1]?.thumbnailUrl).toBeNull();
    expect(sendMedia).toHaveBeenCalledTimes(1);
    expect(sendText).not.toHaveBeenCalled();
    expect(result).toEqual({ ok: true, providerUsed: "link", fallbackUsed: true });
  });

  it("faz fallback automático para sendText quando sendButtons falha e não há imagem", async () => {
    const sendButtons = vi.fn().mockRejectedValue(new Error("400 unsupported"));
    const sendMedia = vi.fn().mockResolvedValue(undefined);
    const sendText = vi.fn().mockResolvedValue(undefined);

    const result = await sendWhatsAppWithFallback(
      {
        phone: "(62) 9958-9616",
        sendStyle: "botao",
        linkText: "Olá Julio! https://app.uplist.com.br/assinatura",
        image: null,
        publicThumbnailUrl: "https://app.uplist.com.br/api/public/whatsapp-media?key=today",
        buttonDescription: "Olá Julio!",
        buttonText: "Renovar",
        buttonUrl: "https://app.uplist.com.br/assinatura",
      },
      { sendButtons, sendMedia, sendText },
    );

    expect(sendButtons).toHaveBeenCalledTimes(1);
    expect(sendButtons.mock.calls[0]?.[1]?.thumbnailUrl).toBe(
      "https://app.uplist.com.br/api/public/whatsapp-media?key=today",
    );
    expect(sendMedia).not.toHaveBeenCalled();
    expect(sendText).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: true, providerUsed: "link", fallbackUsed: true });
  });
});
