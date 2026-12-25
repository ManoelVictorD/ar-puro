// visual-qa.mjs — QA visual real (fechamento total 17/12/2026, A84/A85/A94/A95/A96):
// axe-core (WCAG 2.1 AA, reprova critical/serious), regressão visual contra
// baselines PNG versionadas e screenshot QA nos 3 viewports
// desktop 1440x900, tablet 768x1024 e mobile 390x844, console silencioso
// (escuta console + pageerror e reprova qualquer mensagem), overflow
// horizontal zero e estado carregando presente no HTML inicial e removido
// após a inicialização. Baselines em tests/visual-regression/; atualizar só
// com revisão visual registrada: node scripts/visual-qa.mjs --update-baseline
import { execSync } from "node:child_process";
import { createServer } from "node:http";
import { closeSync, existsSync, fstatSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const args = process.argv.slice(2);
const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const cfg = JSON.parse(readFileSync(join(raiz, "scripts", "visual-qa.json"), "utf8"));
const requireTools = createRequire(join(raiz, cfg.toolsDir || ".", "package.json"));
const { chromium } = requireTools("playwright-core");
const { PNG } = requireTools("pngjs");
const VIEWPORTS = [
  { nome: "desktop", width: 1440, height: 900 },
  { nome: "tablet", width: 768, height: 1024 },
  { nome: "mobile", width: 390, height: 844 },
];
const dir = join(raiz, cfg.dir || "dist");
const entry = cfg.entry || "index.html";
if (!existsSync(join(dir, entry))) {
  console.error(`ERRO: ${dir}/${entry} não existe (rode o build antes).`);
  process.exit(2);
}
const tipos = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".json": "application/json", ".csv": "text/csv", ".woff2": "font/woff2", ".woff": "font/woff", ".png": "image/png", ".jpg": "image/jpeg", ".ico": "image/x-icon", ".webmanifest": "application/manifest+json", ".wasm": "application/wasm", ".txt": "text/plain" };
const servidor = createServer((req, res) => {
  let caminho = decodeURIComponent((req.url || "/").split("?")[0]);
  if (cfg.base && caminho.startsWith(cfg.base)) caminho = "/" + caminho.slice(cfg.base.length);
  if (caminho === "/") caminho = "/" + entry;
  const arquivo = normalize(join(dir, caminho));
  let dados = null;
  if (arquivo.startsWith(dir)) {
    let fd;
    try {
      fd = openSync(arquivo, "r");
      if (fstatSync(fd).isFile()) dados = readFileSync(fd);
    } catch { dados = null; } finally {
      if (fd !== undefined) closeSync(fd);
    }
  }
  if (dados === null) {
    if (extname(caminho) && extname(caminho) !== ".html") { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": "text/html" });
    res.end(readFileSync(join(dir, entry)));
    return;
  }
  res.writeHead(200, { "content-type": tipos[extname(arquivo)] ?? "application/octet-stream" });
  res.end(dados);
});
await new Promise((r) => servidor.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${servidor.address().port}${cfg.base || "/"}`;

function findChrome() {
  for (const env of [process.env.CHROME_PATH, process.env.CHROMIUM_EXECUTABLE]) {
    if (env && existsSync(env)) return env;
  }
  const cache = join(homedir(), ".cache", "ms-playwright");
  try {
    for (const e of readdirSync(cache).sort().reverse()) {
      for (const rel of ["chrome-headless-shell-linux64/chrome-headless-shell", "chrome-linux/chrome", "chrome-linux64/chrome"]) {
        const p = join(cache, e, rel);
        if (existsSync(p)) return p;
      }
    }
  } catch { /* cache ausente */ }
  for (const name of ["google-chrome-stable", "google-chrome", "chromium", "chromium-browser"]) {
    try {
      const found = execSync(`command -v ${name}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
      if (found) return found;
    } catch { /* próximo */ }
  }
  return null;
}
const executablePath = findChrome();
if (!executablePath) { console.error("ERRO: nenhum Chrome/Chromium encontrado."); servidor.close(); process.exit(2); }
const axeSource = readFileSync(join(raiz, cfg.toolsDir || ".", "node_modules", "axe-core", "axe.min.js"), "utf8");
const browser = await chromium.launch({
  executablePath,
  args: ["--no-sandbox", "--disable-gpu", "--disable-dev-shm-usage", "--no-first-run", "--enable-unsafe-swiftshader", "--use-angle=swiftshader"],
});
let falhas = 0;
const maxDiffRatio = cfg.maxDiffRatio ?? 0.02;
try {
  // Estado carregando: presente no HTML servido antes do JS rodar.
  const htmlInicial = readFileSync(join(dir, entry), "utf8"); // arquivo local, sem requisição de rede com dado de arquivo
  if (!htmlInicial.includes('data-estado="carregando"')) {
    console.error("estados-ui: HTML inicial sem estado carregando (data-estado)");
    falhas += 1;
  } else {
    console.log("estados-ui: estado carregando presente no HTML inicial");
  }
  for (const vp of VIEWPORTS) {
    const page = await browser.newPage({ viewport: { width: vp.width, height: vp.height }, reducedMotion: "reduce", bypassCSP: true });
    const mensagens = [];
    page.on("console", (msg) => mensagens.push(`console.${msg.type()}: ${msg.text()}`));
    page.on("pageerror", (err) => mensagens.push(`pageerror: ${err.message}`));
    await page.goto(url, { waitUntil: "load", timeout: 30000 });
    await page.waitForFunction(() => document.body && document.body.textContent.trim().length > 20, { timeout: 15000 });
    await page.waitForTimeout(cfg.settleMs ?? 800);
    const carregandoRestante = await page.evaluate(() => document.querySelectorAll('[data-estado="carregando"]').length);
    if (carregandoRestante > 0) {
      console.error(`estados-ui ${vp.nome}: estado carregando não foi removido após inicializar`);
      falhas += 1;
    }
    await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;font-family:'DejaVu Sans',sans-serif!important}canvas{visibility:hidden!important}html{scrollbar-width:none!important}::-webkit-scrollbar{display:none!important}" });
    await page.waitForTimeout(200);

    await page.evaluate(axeSource);
    const violacoes = await page.evaluate(async () => {
      const r = await window.axe.run(document, { runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, nodes: v.nodes.length, alvos: v.nodes.slice(0, 3).map((n) => n.target.join(" ")) }));
    });
    const graves = violacoes.filter((v) => v.impact === "serious" || v.impact === "critical");
    console.log(`axe ${vp.nome} (${vp.width}x${vp.height}): violações=${violacoes.length} graves=${graves.length}`);
    for (const v of violacoes) console.log(`  [${v.impact}] ${v.id} (${v.nodes} nós) ${v.alvos.join(" | ")}`);
    if (graves.length > 0) falhas += graves.length;

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(`overflow horizontal ${vp.nome}: ${overflow}px`);
    if (overflow > 1) falhas += 1;

    const shot = await page.screenshot({ type: "png", animations: "disabled" });
    mkdirSync(join(raiz, "qa-visual-actual"), { recursive: true });
    writeFileSync(join(raiz, "qa-visual-actual", `${vp.nome}.png`), shot);
    const baselinePath = join(raiz, "tests", "visual-regression", `baseline-${vp.nome}.png`);
    if (args.includes("--update-baseline")) {
      mkdirSync(dirname(baselinePath), { recursive: true });
      writeFileSync(baselinePath, shot);
      console.log(`visual-regression ${vp.nome}: baseline atualizada (${shot.length} bytes) — revisão visual registrada`);
    } else if (!existsSync(baselinePath)) {
      console.error(`visual-regression ${vp.nome}: baseline ausente ${baselinePath}`);
      falhas += 1;
    } else {
      const expected = PNG.sync.read(readFileSync(baselinePath));
      const actual = PNG.sync.read(shot);
      if (expected.width !== actual.width || expected.height !== actual.height) {
        console.error(`visual-regression ${vp.nome}: dimensões ${actual.width}x${actual.height} != baseline ${expected.width}x${expected.height}`);
        falhas += 1;
      } else {
        let diff = 0;
        for (let i = 0; i < expected.data.length; i += 4) {
          if (Math.abs(expected.data[i] - actual.data[i]) > 16 || Math.abs(expected.data[i + 1] - actual.data[i + 1]) > 16 || Math.abs(expected.data[i + 2] - actual.data[i + 2]) > 16) diff++;
        }
        const ratio = diff / (expected.width * expected.height);
        console.log(`visual-regression ${vp.nome}: diff ${(ratio * 100).toFixed(3)}% (máx ${(maxDiffRatio * 100).toFixed(1)}%)`);
        if (ratio > maxDiffRatio) { console.error(`visual-regression ${vp.nome}: diff acima do teto`); falhas += 1; }
      }
    }
    if (mensagens.length > 0) {
      console.error(`console-zero ${vp.nome}: ${mensagens.length} mensagem(ns): ${mensagens.join(" ;; ")}`);
      falhas += mensagens.length;
    } else {
      console.log(`console-zero ${vp.nome}: silencioso`);
    }
    await page.close();
  }
} finally { await browser.close(); servidor.close(); }
if (falhas > 0) { console.error(`VISUAL-QA NÃO PASSA: ${falhas} falha(s).`); process.exit(1); }
console.log("OK: axe sem critical/serious, visual-regression 3 viewports dentro do teto, console silencioso, sem overflow.");
