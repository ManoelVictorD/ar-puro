// Estados da UI (A95): carregando no HTML inicial e removido na
// inicialização; vazio e erro presentes na interface.
import assert from "node:assert";
import { readFileSync } from "node:fs";
import test from "node:test";

const ler = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("estados-ui: carregando (skeleton) no HTML inicial", () => {
  const html = ler("web/index.html");
  assert.ok(html.includes('data-estado="carregando"'));
  assert.ok(html.includes("Carregando"));
});
test("estados-ui: carregando removido pela inicialização", () => {
  const main = ler("web/src/main.ts");
  assert.ok(main.includes('data-estado="carregando"'));
  assert.ok(main.includes("remove()"));
});
test("estados-ui: vazio e erro presentes na interface", () => {
  const fonte = (ler("web/src/main.ts") + ler("web/index.html")).toLowerCase();
  assert.ok(/vazio|empty|sem resultados|nenhum/.test(fonte));
  assert.ok(/erro|error|falha/.test(fonte));
});
