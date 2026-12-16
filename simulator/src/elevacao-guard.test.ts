// Elevação onda 12 (16/12/2026, piso A88/A89): guarda anti-innerHTML
// dinâmico e anti-monolito de UI (>800 linhas). Nenhum arquivo de
// interface alterado nesta onda (não-visual); a guarda trava a premissa.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
const DIRS = ["src", "../web/src"];
function arquivos(dir: string): string[] {
  const out: string[] = [];
  for (const nome of readdirSync(dir)) {
    const caminho = join(dir, nome);
    if (statSync(caminho).isDirectory()) out.push(...arquivos(caminho));
    else if (/\.(js|mjs|ts|tsx|jsx|html)$/.test(nome) && !/\.test\./.test(nome)) out.push(caminho);
  }
  return out;
}
describe("elevação onda 12 — innerHTML seguro e monolito de UI", () => {
  it("nenhum innerHTML/outerHTML/document.write/dangerouslySetInnerHTML em src/web", () => {
    for (const dir of DIRS) {
      for (const arquivo of arquivos(join(process.cwd(), dir))) {
        const codigo = readFileSync(arquivo, "utf8")
          .replace(/\/\*[\s\S]*?\*\//g, "")
          .replace(/^\s*\/\/.*$/gm, "");
        expect(codigo, arquivo).not.toMatch(/\.(innerHTML|outerHTML)\s*\+?=/);
        expect(codigo, arquivo).not.toMatch(/document\.write\s*\(/);
        expect(codigo, arquivo).not.toContain("dangerouslySetInnerHTML");
      }
    }
  });
  it("nenhum arquivo de código de UI acima de 800 linhas", () => {
    for (const dir of DIRS) {
      for (const arquivo of arquivos(join(process.cwd(), dir))) {
        const linhas = readFileSync(arquivo, "utf8").split("\n").length;
        expect(linhas, arquivo).toBeLessThanOrEqual(800);
      }
    }
  });
});
