// check-frescor.mjs — onda 12 (16/12/2026, piso A87): dado/fonte com
// validade vencida falha aqui mesmo sem push (workflow frescor-dados.yml
// semanal). atualizado_em + validadeDias < hoje = re-revisar a fonte.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(readFileSync(join(raiz, "scripts", "frescor-dados.json"), "utf8"));
let falhas = 0;
for (const item of cfg.itens) {
  const idade = Math.floor((Date.now() - Date.parse(item.atualizado_em)) / 86400000);
  console.log(`${item.nome}: atualizado_em=${item.atualizado_em} idade=${idade}d (validade ${item.validadeDias}d) fonte=${item.fonte}`);
  if (!(idade >= 0 && idade <= item.validadeDias)) falhas += 1;
  if (item.contemEm) {
    const texto = readFileSync(join(raiz, item.contemEm.arquivo), "utf8");
    if (!texto.includes(item.contemEm.trecho)) { console.error(`FRESCOR: trecho esperado ausente em ${item.contemEm.arquivo}: ${item.contemEm.trecho}`); falhas += 1; }
  }
}
if (falhas) { console.error("FRESCOR VENCIDO: re-revisar fonte/dado."); process.exit(1); }
console.log("OK: fontes/dados dentro da validade de revisão.");
