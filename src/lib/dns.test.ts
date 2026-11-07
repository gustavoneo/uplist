import { describe, expect, it } from "vitest";
import { dnsOf, swapDns } from "./dns";

describe("swapDns", () => {
  it("changes only the server and keeps user and password", () => {
    expect(swapDns("http://velho.com:8080/get.php?username=ana&password=123&type=m3u_plus", "http://velho.com:8080", "http://novo.net:80"))
      .toBe("http://novo.net/get.php?username=ana&password=123&type=m3u_plus");
  });
  it("accepts the old server typed without http", () => {
    expect(swapDns("http://velho.com:8080/a?b=1", "velho.com:8080", "novo.net:2095")).toBe("http://novo.net:2095/a?b=1");
  });
  it("leaves lists from other servers alone", () => {
    expect(swapDns("http://outro.com:8080/x", "http://velho.com:8080", "http://novo.net")).toBeNull();
    expect(swapDns("http://velho.com:2095/x", "http://velho.com:8080", "http://novo.net")).toBeNull();
  });
  it("reads the server of a list", () => { expect(dnsOf("HTTP://Srv.com:8080/get.php")).toBe("http://srv.com:8080"); });
});
