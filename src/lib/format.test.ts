import { describe, expect, it } from "vitest";
import { formatMac, formatPhone } from "./iptv";

describe("cadastro formats", () => {
  it("MAC is uppercase", () => expect(formatMac("94:8d:4b:0b:2d:c2")).toBe("94:8D:4B:0B:2D:C2"));
  it("phone uses (21)99999-9999", () => expect(formatPhone("21971456328")).toBe("(21)97145-6328"));
  it.each(["+55 (21) 97145-6328", "55 21 97145-6328", "5521971456328"])("removes WhatsApp country code from %s", (phone) => {
    expect(formatPhone(phone)).toBe("(21)97145-6328");
  });
  it("removes country code from a ten-digit national number", () => {
    expect(formatPhone("+55 85 9217-3306")).toBe("(85)9217-3306");
  });
  it.each([["55971456328", "(55)97145-6328"], ["5532145678", "(55)3214-5678"], ["+55 55 97145-6328", "(55)97145-6328"]])("preserves national DDD 55 in %s", (phone, expected) => {
    expect(formatPhone(phone)).toBe(expected);
  });
  it("keeps partial input and already formatted national numbers stable", () => {
    expect(formatPhone("55")).toBe("(55");
    expect(formatPhone("(21)97145-6328")).toBe("(21)97145-6328");
  });
  it("preserves the complete Mozambique WhatsApp number", () => {
    expect(formatPhone("+258 84 812 3551")).toBe("+258 84 812 3551");
    expect(formatPhone(formatPhone("+258 84 812 3551"))).toBe("+258 84 812 3551");
  });
  it("supports international numbers shorter than Brazilian numbers", () => {
    expect(formatPhone("+1 202 555 0123")).toBe("+1 202 555 0123");
    expect(formatPhone("+351 912 345 678")).toBe("+351 912 345 678");
  });
  it("keeps a long foreign number without an explicit plus", () => {
    expect(formatPhone("258848123551")).toBe("+258848123551");
  });
  it("allows international entry digit by digit including partial Brazil DDI", () => {
    let value = "";
    for (const char of "+258848123551") value = formatPhone(value + char);
    expect(value).toBe("+258848123551");
    expect(formatPhone("+")).toBe("+");
    expect(formatPhone("+55")).toBe("+55");
    let brazil = "";
    for (const char of "+5521971456328") brazil = formatPhone(brazil + char);
    expect(brazil).toBe("(21)97145-6328");
  });
  it("supports up to 15 international digits", () => {
    expect(formatPhone("+123456789012345")).toBe("+123456789012345");
    expect(formatPhone("+1234567890123456")).toBe("+123456789012345");
  });
});
describe("MACs fora do padrão", () => {
  it("aceita letras como o FunPlay gera", async () => {
    const { isValidMac } = await import("./iptv");
    expect(formatMac("sr:un:nz:qm:91:2j")).toBe("SR:UN:NZ:QM:91:2J");
    expect(isValidMac("SR:UN:NZ:QM:91:2J")).toBe(true);
  });
  it("accepts saved FunPlay MACs in either letter case without altering their value", async () => {
    const { isValidMac } = await import("./iptv");
    expect(isValidMac("sr:un:nz:qm:91:2j")).toBe(true);
    expect(isValidMac("SR:un:NZ:qm:91:2J")).toBe(true);
    expect(isValidMac("SR:UN:NZ:QM:91:2")).toBe(false);
    expect(isValidMac("SR:UN:NZ:QM:91:2!")).toBe(false);
  });
});
