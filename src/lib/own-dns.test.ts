import { describe, expect, it } from "vitest";
import { swapDns } from "./own-dns";
describe("trocar pela DNS própria", () => {
  it("substitui só o servidor da lista colada", () => {
    expect(swapDns("http://cineplusmax.xyz/get.php?username=768986&password=1&type=m3u_plus", "http://orion.top:8080/"))
      .toBe("http://orion.top:8080/get.php?username=768986&password=1&type=m3u_plus");
  });
});
