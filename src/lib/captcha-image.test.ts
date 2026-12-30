import { describe, expect, it } from "vitest";
import { prepareCaptchaSvg } from "./captcha-image";

describe("prepareCaptchaSvg", () => {
  it("strips svg-captcha noise curves and lines while converting glyphs to high-contrast dark fill", () => {
    const noisySvg = [
      '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="50" viewBox="0,0,150,50">',
      '<rect width="100%" height="100%" fill="#f0f0f0"/>',
      '<path d="M2 10 C40 40, 80 5, 148 30" stroke="#999" fill="none"/>',
      '<line x1="0" y1="25" x2="150" y2="25" stroke="#aaa"/>',
      '<path fill="#d2b48c" d="M10 40 L20 10 L30 40 Z"/>',
      '<path fill="#add8e6" d="M45 40 L55 10 L65 40 Z"/>',
      '<path fill="#90ee90" d="M80 40 L90 10 L100 40 Z"/>',
      "</svg>",
    ].join("");

    const result = prepareCaptchaSvg(noisySvg);

    expect(result.width).toBe(300);
    expect(result.height).toBe(124);
    expect(result.svg).not.toContain('fill="none"');
    expect(result.svg).not.toContain("<line");
    expect(result.svg).toContain('fill="#ffffff"');
    expect((result.svg.match(/fill="#111111"/g) ?? []).length).toBe(3);
  });

  it("preserves stroked paths when SVG does not use filled glyph paths", () => {
    const strokedSvg =
      '<svg viewBox="0 0 120 40"><path d="M10 30 L20 10" stroke="#333" fill="none"/></svg>';
    const result = prepareCaptchaSvg(strokedSvg);

    expect(result.svg).toContain('d="M10 30 L20 10"');
    expect(result.width).toBe(240);
    expect(result.height).toBe(104);
  });
});
