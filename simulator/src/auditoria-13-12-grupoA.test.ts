// Regressão auditoria 13/12 (grupo A): escapeMarkdown não escapava
// link/imagem/código — nome livre virava link clicável e imagem de
// rastreio no relatório .md baixado.
import { describe, expect, it } from "vitest";
import { escapeMarkdown } from "./pmoc.js";

describe("escapeMarkdown — link, imagem e código", () => {
  it("neutraliza link e imagem em Markdown", () => {
    const escaped = escapeMarkdown("[clique](javascript:alert(1)) ![x](https://evil.example/t.png)");
    expect(escaped).not.toContain("[clique](");
    expect(escaped).not.toContain("![x](");
    expect(escaped).toContain("\\[clique\\]\\(");
    expect(escaped).toContain("\\!\\[x\\]");
  });
  it("neutraliza trecho de código com crases", () => {
    expect(escapeMarkdown("nome `codigo` fim")).toContain("\\`codigo\\`");
  });
  it("texto comum continua legível", () => {
    expect(escapeMarkdown("Escola Municipal Central")).toBe("Escola Municipal Central");
  });
});
