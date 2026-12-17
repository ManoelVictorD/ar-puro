// Testes antecipatórios (A109): golden (baselines/versionamento visual)
// + combinatorial (estados × viewports) + metamórfico (config estável
// sob reordenação de chaves). Reprovam se baseline sumir ou viewport mudar.
import assert from "node:assert";
import { existsSync, readFileSync } from "node:fs";
import test from "node:test";

const ler = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("golden: baselines visual-regression dos 3 viewports versionadas", () => {
  for (const vp of ["desktop", "tablet", "mobile"]) {
    const p = new URL(`../tests/visual-regression/baseline-${vp}.png`, import.meta.url);
    assert.ok(existsSync(p), `baseline ${vp} ausente`);
    assert.ok(readFileSync(p).length > 10000, `baseline ${vp} suspeita de vazia`);
  }
});
test("combinatorial: visual-qa cobre desktop 1440, tablet 768 e mobile 390", () => {
  const qa = ler("scripts/visual-qa.mjs");
  for (const largura of ["1440", "768", "390"]) assert.ok(qa.includes(largura));
  for (const nome of ["desktop", "tablet", "mobile"]) assert.ok(qa.includes(nome));
});
test("metamórfico: config do visual-qa é JSON estável e reprova diff", () => {
  const cfg = JSON.parse(ler("scripts/visual-qa.json"));
  const reordenado = JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(cfg).reverse())));
  assert.deepEqual(reordenado, cfg);
  assert.ok(cfg.maxDiffRatio > 0 && cfg.maxDiffRatio <= 0.02);
});
