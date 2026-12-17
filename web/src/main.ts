// Ar Puro — painel web: qualidade do ar interior contra a ABNT
// NBR 17037:2023 + relatório de acompanhamento do PMOC (Lei 13.589/2018).
//
// Frame-buster (A7/A39): o GitHub Pages não permite header
// Content-Security-Policy com `frame-ancestors`, então a proteção contra
// framing é esta — o site nunca roda dentro de um iframe de terceiros.
// Sem `frame-ancestors` na meta CSP (a diretiva só vale por header e
// geraria mensagem no console).
try {
  if (window.top !== null && window.top !== window.self) {
    window.top.location.href = window.self.location.href;
  }
} catch {
  // Iframe sandbox pode bloquear a navegação do topo: sem erro no
  // console (A39) — a página segue utilizável dentro do quadro.
}

import {
  AlertEngine,
  SCENARIOS,
  SimulatedSensor,
  airQualityIndex,
  buildPmocReport,
  classifyReading,
  initialRoomState,
  maintenanceStatus,
  overallStatus,
  pmocReportMarkdown,
  requiredOutdoorAir,
  scenarioById,
  steadyStateCo2Ppm,
  stepRoom,
  type AirReading,
  type Equipment,
  type MaintenanceRecord,
  type OccupancyInput,
  type RoomConfig,
  type RoomState,
  type TimedReading,
} from "../../simulator/src/index.js";

// ---------------------------------------------------------------------------
// Estado
// ---------------------------------------------------------------------------

interface AlertFeedItem {
  when: string;
  text: string;
  closed: boolean;
}

let scenarioId = "sala-de-aula";
let config: RoomConfig = { ...scenarioById(scenarioId).config };
let occupancy: OccupancyInput = { ...scenarioById(scenarioId).occupancy };
let roomName = scenarioById(scenarioId).roomName;
let state: RoomState = initialRoomState(config);
let sensor = new SimulatedSensor({ seed: 20261212 });
let alertEngine = new AlertEngine();
let readings: TimedReading[] = [];
let lastReading: AirReading | null = null;
let alertFeed: AlertFeedItem[] = [];
let daysSimulated = 0;
let reportPreview = "";

const STEP_MINUTES = 5;
/** Horário de uso do ambiente (ocupação plena): 8h–18h. */
const OCCUPIED_START = 8 * 60;
const OCCUPIED_END = 18 * 60;

function occupancyAt(minuteOfDay: number): OccupancyInput {
  const occupied = minuteOfDay >= OCCUPIED_START && minuteOfDay < OCCUPIED_END;
  return occupied ? occupancy : { ...occupancy, people: 0, pm25SourceUgPerHour: 0, pm10SourceUgPerHour: 0 };
}

function formatClock(elapsedMinutes: number): string {
  const day = Math.floor(elapsedMinutes / (24 * 60)) + 1;
  const minuteOfDay = Math.floor(elapsedMinutes % (24 * 60));
  const hh = String(Math.floor(minuteOfDay / 60)).padStart(2, "0");
  const mm = String(minuteOfDay % 60).padStart(2, "0");
  return `dia ${day}, ${hh}:${mm}`;
}

function simulateDays(days: number): void {
  const steps = Math.round((days * 24 * 60) / STEP_MINUTES);
  for (let i = 0; i < steps; i += 1) {
    const minuteOfDay = state.elapsedMinutes % (24 * 60);
    state = stepRoom(config, state, occupancyAt(minuteOfDay), STEP_MINUTES);
    const reading = sensor.read(config, state);
    lastReading = reading;
    readings.push({ atMinute: state.elapsedMinutes, reading });
    const events = alertEngine.ingest(reading, state.elapsedMinutes, roomName);
    for (const event of events) {
      alertFeed.unshift({
        when: formatClock(event.atMinute),
        text: event.message,
        closed: event.transition === "fechou",
      });
    }
  }
  if (alertFeed.length > 30) alertFeed.length = 30;
  // Mantém no máximo ~14 dias de leituras (5 em 5 min) para o relatório.
  const maxReadings = 14 * 24 * 12;
  if (readings.length > maxReadings) readings = readings.slice(-maxReadings);
  daysSimulated += days;
  render();
}

function resetSimulation(): void {
  const scenario = scenarioById(scenarioId);
  config = { ...scenario.config };
  occupancy = { ...scenario.occupancy };
  roomName = scenario.roomName;
  state = initialRoomState(config);
  sensor = new SimulatedSensor({ seed: 20261212 });
  alertEngine = new AlertEngine();
  readings = [];
  lastReading = null;
  alertFeed = [];
  daysSimulated = 0;
  reportPreview = "";
  // Um dia inicial para o painel abrir com história, não vazio.
  simulateDays(1);
}

// ---------------------------------------------------------------------------
// Utilidades de DOM (só textContent — nunca innerHTML com dado variável)
// ---------------------------------------------------------------------------

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text?: string,
  className?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

const fmt = (value: number, digits = 0): string =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

// ---------------------------------------------------------------------------
// Gráficos (canvas 2D, sem dependência externa)
// ---------------------------------------------------------------------------

interface Series {
  label: string;
  color: string;
  values: number[];
  limit?: number;
  limitLabel?: string;
}

function drawLineChart(canvas: HTMLCanvasElement, series: Series[], unit: string): void {
  const dpr = window.devicePixelRatio || 1;
  const width = 760;
  const height = 250;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, width, height);

  const padLeft = 52;
  const padRight = 14;
  const padTop = 18;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  let maxValue = 0;
  for (const item of series) {
    for (const value of item.values) {
      if (Number.isFinite(value) && value > maxValue) maxValue = value;
    }
    if (item.limit !== undefined && item.limit > maxValue) maxValue = item.limit;
  }
  maxValue = maxValue <= 0 ? 1 : maxValue * 1.12;

  ctx.font = "11px system-ui, sans-serif";
  ctx.strokeStyle = "#d9cfb8";
  ctx.fillStyle = "#3d5c4b";
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = padTop + (plotH / 4) * i;
    const value = maxValue * (1 - i / 4);
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(padLeft + plotW, y);
    ctx.stroke();
    ctx.fillText(`${fmt(value)} ${unit}`, 4, y + 4);
  }

  for (const item of series) {
    if (item.limit !== undefined) {
      const y = padTop + plotH * (1 - item.limit / maxValue);
      ctx.strokeStyle = "#c1440e";
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(padLeft + plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#c1440e";
      ctx.fillText(item.limitLabel ?? `limite ${fmt(item.limit)}`, padLeft + 6, y - 5);
    }
    ctx.strokeStyle = item.color;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    let started = false;
    item.values.forEach((value, index) => {
      if (!Number.isFinite(value)) {
        started = false;
        return;
      }
      const x = padLeft + (plotW * index) / Math.max(1, item.values.length - 1);
      const y = padTop + plotH * (1 - Math.min(value, maxValue) / maxValue);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    });
    ctx.stroke();
  }
  ctx.fillStyle = "#3d5c4b";
  ctx.fillText("últimas 24 h simuladas (5 em 5 min, ocupação 8h–18h)", padLeft, height - 8);
}

function lastDayReadings(): TimedReading[] {
  if (readings.length === 0) return [];
  const last = readings[readings.length - 1]?.atMinute ?? 0;
  return readings.filter((r) => r.atMinute >= last - 24 * 60);
}

// ---------------------------------------------------------------------------
// PMOC — inventário e calendário de exemplo (editáveis no código/relatório)
// ---------------------------------------------------------------------------

const EQUIPMENT: Equipment[] = [
  { tag: "SPLIT-01", type: "Split hi-wall", room: "Sala 204", capacityBtuPerHour: 24000 },
  { tag: "SPLIT-02", type: "Split hi-wall", room: "Sala 205", capacityBtuPerHour: 24000 },
  { tag: "CASSETE-01", type: "Cassete", room: "Auditório", capacityBtuPerHour: 36000 },
];

function isoDaysFromToday(offsetDays: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + offsetDays);
  return date.toISOString().slice(0, 10);
}

function maintenanceRecords(): MaintenanceRecord[] {
  return [
    { activityId: "filtros", lastDoneIso: isoDaysFromToday(-45) },
    { activityId: "bandeja-dreno", lastDoneIso: isoDaysFromToday(-20) },
    { activityId: "serpentina", lastDoneIso: isoDaysFromToday(-60) },
    { activityId: "ventiladores", lastDoneIso: isoDaysFromToday(-85) },
    { activityId: "captacao-ar-externo", lastDoneIso: isoDaysFromToday(-120) },
    { activityId: "dutos", lastDoneIso: isoDaysFromToday(-150) },
    { activityId: "analise-laboratorial", lastDoneIso: null },
    { activityId: "calibracao-sensores", lastDoneIso: isoDaysFromToday(-30) },
  ];
}

function generateReport(): string {
  const report = buildPmocReport({
    establishment: "Escola Horizonte (ambiente de demonstração)",
    address: "Endereço do estabelecimento — preencher no PMOC oficial",
    responsibleTechnician: "Responsável técnico habilitado — nome e registro profissional",
    equipment: EQUIPMENT,
    readings,
    maintenance: maintenanceRecords(),
    reportDateIso: isoDaysFromToday(0),
    periodLabel: `${Math.min(daysSimulated, 14)} dia(s) de medição contínua simulada (janela retida de até 14 dias)`,
  });
  return pmocReportMarkdown(report);
}

function downloadReport(): void {
  const markdown = generateReport();
  reportPreview = markdown;
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = "relatorio-pmoc-ar-puro.md";
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
  render();
}

// ---------------------------------------------------------------------------
// Renderização
// ---------------------------------------------------------------------------

const app = document.getElementById("app");

function verdictText(status: string): { stamp: string; title: string; detail: string } {
  switch (status) {
    case "conforme":
      return {
        stamp: "Conforme",
        title: "Ar dentro dos padrões da NBR 17037:2023",
        detail:
          "Todos os parâmetros medidos estão dentro das referências da norma neste momento. O relatório do PMOC abaixo mostra o período inteiro, não só o instante.",
      };
    case "atencao":
      return {
        stamp: "Atenção",
        title: "Ar dentro da norma, mas perto do limite",
        detail:
          "Algum parâmetro está a menos de 10% da margem. É o aviso antes de virar não conformidade no relatório.",
      };
    case "nao-conforme":
      return {
        stamp: "Não conforme",
        title: "Ar fora dos padrões da NBR 17037:2023",
        detail:
          "Pelo menos um parâmetro estourou a referência da norma. Veja o cartão em destaque e a recomendação correspondente — é exatamente o que a fiscalização do PMOC procura.",
      };
    default:
      return {
        stamp: "Falha",
        title: "Sem leitura válida do sensor",
        detail:
          "Falha de medição nunca é tratada como conformidade. Verifique o sensor e registre a ocorrência no PMOC.",
      };
  }
}

function render(): void {
  if (!app) return;
  const focusedId = document.activeElement?.id || null;
  app.replaceChildren();
  const wrap = el("div", undefined, "wrap");
  app.appendChild(wrap);

  // Cabeçalho
  const header = el("header", undefined, "topo");
  const brand = el("div", undefined, "marca");
  const seal = el("div", undefined, "selo");
  seal.setAttribute("aria-hidden", "true");
  const sealSvg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  sealSvg.setAttribute("viewBox", "0 0 32 32");
  sealSvg.setAttribute("width", "40");
  sealSvg.setAttribute("height", "40");
  const sealPath = document.createElementNS("http://www.w3.org/2000/svg", "path");
  sealPath.setAttribute("d", "M7 12h11a4 4 0 1 0-4-4M5 18h15a4 4 0 1 1-4 4M8 24h7");
  sealPath.setAttribute("stroke", "#D8F3DC");
  sealPath.setAttribute("stroke-width", "2.4");
  sealPath.setAttribute("fill", "none");
  sealPath.setAttribute("stroke-linecap", "round");
  sealSvg.appendChild(sealPath);
  seal.appendChild(sealSvg);
  brand.appendChild(seal);
  const brandText = el("div");
  brandText.appendChild(el("h1", "Ar Puro"));
  brandText.appendChild(
    el(
      "p",
      "Qualidade do ar interior medida de forma contínua, julgada pela ABNT NBR 17037:2023 e transformada no relatório de acompanhamento do PMOC que a Lei 13.589/2018 exige.",
    ),
  );
  brand.appendChild(brandText);
  header.appendChild(brand);
  const chips = el("div", undefined, "chips");
  chips.appendChild(el("span", "Lei 13.589/2018 — PMOC obrigatório", "chip destaque"));
  chips.appendChild(el("span", "ABNT NBR 17037:2023", "chip"));
  chips.appendChild(el("span", "Simulador sem hardware", "chip"));
  chips.appendChild(el("span", "Firmware ESP32 incluído", "chip"));
  header.appendChild(chips);
  wrap.appendChild(header);

  const reading = lastReading;
  const verdicts = reading ? classifyReading(reading) : [];
  const overall = reading ? overallStatus(verdicts) : "falha";
  const index = reading ? airQualityIndex(reading) : 0;
  const text = verdictText(overall);

  // Carimbo de veredito
  const verdictBox = el("div", undefined, "veredito");
  verdictBox.appendChild(el("div", text.stamp, `carimbo ${overall}`));
  const summary = el("div", undefined, "resumo");
  summary.appendChild(el("h2", `${roomName} — ${text.title}`));
  summary.appendChild(el("p", text.detail));
  summary.appendChild(
    el(
      "p",
      `Momento da leitura: ${formatClock(state.elapsedMinutes)} · ${daysSimulated} dia(s) simulado(s) · alertas ativos: ${alertEngine.activeAlerts().length}`,
    ),
  );
  verdictBox.appendChild(summary);
  const indexBox = el("div", undefined, "indice");
  indexBox.appendChild(el("div", String(index), "numero"));
  indexBox.appendChild(el("div", "índice do ar (0–100)", "rotulo"));
  const bar = el("div", undefined, "barra-indice");
  const barFill = el("div");
  barFill.style.width = `${index}%`;
  bar.appendChild(barFill);
  indexBox.appendChild(bar);
  verdictBox.appendChild(indexBox);
  wrap.appendChild(verdictBox);

  // Cartões de parâmetro
  const grid = el("div", undefined, "grade-parametros");
  for (const verdict of verdicts) {
    const card = el("article", undefined, `parametro ${verdict.status}`);
    card.appendChild(el("div", verdict.label, "nome"));
    card.appendChild(el("div", verdict.valueLabel, "valor"));
    card.appendChild(el("div", `Referência NBR 17037: ${verdict.referenceLabel}`, "referencia"));
    const stateLabel =
      verdict.status === "conforme"
        ? "dentro da norma"
        : verdict.status === "atencao"
          ? "perto do limite"
          : verdict.status === "fora"
            ? "fora da norma"
            : "falha de medição";
    card.appendChild(el("span", stateLabel, "estado"));
    card.appendChild(el("p", verdict.explanation, "explicacao"));
    grid.appendChild(card);
  }
  wrap.appendChild(grid);

  // Simulador
  const simulatorSection = el("section", undefined, "painel");
  simulatorSection.appendChild(el("h2", "Simulador do ambiente"));
  simulatorSection.appendChild(
    el(
      "p",
      "A mesma física (balanço de massa de CO₂ e partículas) e os mesmos sensores simulados (SCD41 + PMS5003) que o firmware ESP32 usa no ambiente real. Mude a ocupação, a renovação e o filtro e veja o veredito mudar — é assim que se descobre, antes da fiscalização, que a sala de aula sem captação de ar externo não passa.",
      "intro",
    ),
  );
  const columns = el("div", undefined, "duas-colunas");
  const controls = el("div");

  const scenarioControl = el("div", undefined, "controle");
  const scenarioLabel = el("label", "Cenário");
  scenarioLabel.htmlFor = "cenario";
  scenarioControl.appendChild(scenarioLabel);
  const scenarioSelect = document.createElement("select");
  scenarioSelect.id = "cenario";
  for (const scenario of SCENARIOS) {
    const option = document.createElement("option");
    option.value = scenario.id;
    option.textContent = scenario.label;
    option.selected = scenario.id === scenarioId;
    scenarioSelect.appendChild(option);
  }
  scenarioSelect.addEventListener("change", () => {
    scenarioId = scenarioSelect.value;
    resetSimulation();
  });
  scenarioControl.appendChild(scenarioSelect);
  scenarioControl.appendChild(el("p", scenarioById(scenarioId).description, "ajuda"));
  controls.appendChild(scenarioControl);

  const slider = (
    id: string,
    label: string,
    min: number,
    max: number,
    step: number,
    value: number,
    format: (v: number) => string,
    help: string,
    onChange: (v: number) => void,
  ): void => {
    const control = el("div", undefined, "controle");
    const labelEl = el("label");
    labelEl.htmlFor = id;
    labelEl.appendChild(document.createTextNode(label));
    const output = el("output", format(value));
    labelEl.appendChild(output);
    control.appendChild(labelEl);
    const input = document.createElement("input");
    input.type = "range";
    input.id = id;
    input.min = String(min);
    input.max = String(max);
    input.step = String(step);
    input.value = String(value);
    input.addEventListener("input", () => {
      const parsed = Number(input.value);
      output.textContent = format(parsed);
      onChange(parsed);
    });
    input.addEventListener("change", () => render());
    control.appendChild(input);
    control.appendChild(el("p", help, "ajuda"));
    controls.appendChild(control);
  };

  slider(
    "ocupantes",
    "Ocupantes no horário de uso",
    0,
    80,
    1,
    occupancy.people,
    (v) => `${fmt(v)} pessoas`,
    "Cada ocupante gera CO₂ e vapor de água. É a ocupação real, não a do projeto, que manda no ar.",
    (v) => {
      occupancy = { ...occupancy, people: v };
    },
  );
  slider(
    "renovacao",
    "Renovação de ar externo",
    0,
    5,
    0.1,
    config.airChangesPerHour,
    (v) => `${fmt(v, 1)} trocas/h`,
    "Split sem captação de ar externo fica perto de 0,2 trocas/h (só infiltração). É aqui que a maioria dos ambientes reprova.",
    (v) => {
      config = { ...config, airChangesPerHour: v };
    },
  );
  slider(
    "filtro",
    "Eficiência do filtro",
    0,
    95,
    1,
    Math.round(config.filterEfficiency * 100),
    (v) => `${fmt(v)}%`,
    "Filtro saturado (vencido no PMOC) filtra quase nada: as partículas sobem mesmo com renovação boa.",
    (v) => {
      config = { ...config, filterEfficiency: v / 100 };
    },
  );
  slider(
    "setpoint",
    "Setpoint de temperatura",
    18,
    28,
    0.5,
    config.setpointC,
    (v) => `${fmt(v, 1)} °C`,
    "A faixa da norma é 21–26 °C. Setpoint fora dela reprova sozinho.",
    (v) => {
      config = { ...config, setpointC: v };
    },
  );

  const buttons = el("div", undefined, "botoes");
  const simulateDay = el("button", "Simular 1 dia");
  simulateDay.addEventListener("click", () => simulateDays(1));
  const simulateWeek = el("button", "Simular 7 dias");
  simulateWeek.addEventListener("click", () => simulateDays(7));
  const reset = el("button", "Reiniciar cenário", "secundario");
  reset.addEventListener("click", () => resetSimulation());
  buttons.append(simulateDay, simulateWeek, reset);
  controls.appendChild(buttons);

  const required = requiredOutdoorAir(occupancy);
  const steady = steadyStateCo2Ppm(config, occupancy);
  const account = el("div", undefined, "conta");
  const accountTitle = el("strong", "A conta da renovação: ");
  account.appendChild(accountTitle);
  account.appendChild(
    document.createTextNode(
      occupancy.people === 0
        ? "sem ocupantes, não há geração de CO₂ a diluir."
        : `para ${fmt(occupancy.people)} ocupantes ficarem dentro de externo + 700 ppm, são necessários ${fmt(required.totalM3PerHour)} m³/h de ar externo (${fmt(required.perPersonM3PerHour, 1)} m³/h por pessoa, ${fmt(required.perPersonLPerSecond, 1)} L/s por pessoa). ` +
            (Number.isFinite(steady)
              ? `Com a renovação atual, o CO₂ estabiliza em ${fmt(steady)} ppm.`
              : "Com renovação zero, o CO₂ sobe sem limite enquanto houver gente."),
    ),
  );
  controls.appendChild(account);
  columns.appendChild(controls);

  const charts = el("div");
  const day = lastDayReadings();
  const co2Chart = document.createElement("canvas");
  co2Chart.className = "chart";
  co2Chart.setAttribute("role", "img");
  co2Chart.setAttribute("aria-label", "Gráfico de CO₂ das últimas 24 horas simuladas");
  charts.appendChild(co2Chart);
  const legend1 = el("div", undefined, "legenda");
  const legendItem = (color: string, label: string): HTMLElement => {
    const item = el("span");
    const sample = el("span", undefined, "amostra");
    sample.style.background = color;
    item.append(sample, document.createTextNode(label));
    return item;
  };
  legend1.append(
    legendItem("#2d6a4f", "CO₂ interno (ppm)"),
    legendItem("#c1440e", `limite NBR 17037: externo + 700 = ${fmt(config.outdoorCo2Ppm + 700)} ppm`),
  );
  charts.appendChild(legend1);

  const pmChart = document.createElement("canvas");
  pmChart.className = "chart";
  pmChart.setAttribute("role", "img");
  pmChart.setAttribute("aria-label", "Gráfico de PM2,5 e PM10 das últimas 24 horas simuladas");
  charts.appendChild(pmChart);
  const legend2 = el("div", undefined, "legenda");
  legend2.append(
    legendItem("#9a6b12", "PM2,5 (µg/m³) — referência 25 (média 24 h)"),
    legendItem("#3d5c4b", "PM10 (µg/m³) — referência 50 (média 24 h)"),
  );
  charts.appendChild(legend2);
  columns.appendChild(charts);
  simulatorSection.appendChild(columns);
  wrap.appendChild(simulatorSection);

  drawLineChart(
    co2Chart,
    [
      {
        label: "CO₂",
        color: "#2d6a4f",
        values: day.map((r) => r.reading.co2Ppm),
        limit: config.outdoorCo2Ppm + 700,
        limitLabel: `limite ${fmt(config.outdoorCo2Ppm + 700)} ppm`,
      },
    ],
    "ppm",
  );
  drawLineChart(
    pmChart,
    [
      { label: "PM2,5", color: "#9a6b12", values: day.map((r) => r.reading.pm25UgM3), limit: 25, limitLabel: "PM2,5: 25" },
      { label: "PM10", color: "#3d5c4b", values: day.map((r) => r.reading.pm10UgM3) },
    ],
    "µg/m³",
  );

  // Alertas
  const alertsSection = el("section", undefined, "painel");
  alertsSection.appendChild(el("h2", "Alertas (histerese + sustentação)"));
  alertsSection.appendChild(
    el(
      "p",
      "Desvio que pisca não vira alerta: o parâmetro precisa ficar fora da norma por 15 minutos para abrir e voltar à faixa com histerese por 10 minutos para fechar. Falha de sensor alerta na hora. É o mesmo motor que roda no ESP32 (buzzer + LED + WhatsApp).",
      "intro",
    ),
  );
  if (alertFeed.length === 0) {
    alertsSection.appendChild(el("p", "Nenhum alerta no período simulado.", "sem-alertas"));
  } else {
    const list = el("ul", undefined, "alertas");
    for (const item of alertFeed) {
      const li = el("li", undefined, item.closed ? "fechou" : "");
      li.appendChild(el("span", item.when, "quando"));
      li.appendChild(document.createTextNode(item.text));
      list.appendChild(li);
    }
    alertsSection.appendChild(list);
  }
  wrap.appendChild(alertsSection);

  // PMOC
  const pmocSection = el("section", undefined, "painel");
  pmocSection.appendChild(el("h2", "Relatório de acompanhamento do PMOC"));
  pmocSection.appendChild(
    el(
      "p",
      "O PMOC (Lei 13.589/2018) não é só o documento assinado uma vez: é manutenção, operação e controle contínuos. Abaixo, o inventário de exemplo, o calendário de manutenção com vencimentos e o relatório gerado das leituras simuladas — conformidade por parâmetro no período, médias de 24 h de partículas e recomendações derivadas dos desvios.",
      "intro",
    ),
  );

  const equipmentTable = el("table");
  equipmentTable.tabIndex = 0;
  const equipmentHead = el("tr");
  for (const heading of ["TAG", "Tipo", "Ambiente", "Capacidade"]) {
    equipmentHead.appendChild(el("th", heading));
  }
  equipmentTable.appendChild(equipmentHead);
  for (const item of EQUIPMENT) {
    const row = el("tr");
    row.append(
      el("td", item.tag),
      el("td", item.type),
      el("td", item.room),
      el("td", `${fmt(item.capacityBtuPerHour)} BTU/h`),
    );
    equipmentTable.appendChild(row);
  }
  pmocSection.appendChild(equipmentTable);
  const totalBtu = EQUIPMENT.reduce((acc, item) => acc + item.capacityBtuPerHour, 0);
  pmocSection.appendChild(
    el(
      "p",
      `Capacidade total: ${fmt(totalBtu)} BTU/h (${fmt(totalBtu / 12000, 1)} TR). Acima de 5 TR (60.000 BTU/h), a Portaria GM/MS 3.523/1998 exige responsável técnico habilitado mantido pelo proprietário, locatário ou preposto.`,
    ),
  );

  const maintenanceTable = el("table");
  maintenanceTable.tabIndex = 0;
  const maintenanceHead = el("tr");
  for (const heading of ["Atividade do plano", "Periodicidade", "Última execução", "Próxima", "Situação"]) {
    maintenanceHead.appendChild(el("th", heading));
  }
  maintenanceTable.appendChild(maintenanceHead);
  for (const item of maintenanceStatus(maintenanceRecords(), isoDaysFromToday(0))) {
    const row = el("tr");
    const situation =
      item.status === "em-dia"
        ? `em dia (faltam ${item.daysRemaining} dia(s))`
        : item.status === "vence-em-breve"
          ? `vence em ${item.daysRemaining} dia(s)`
          : item.status === "vencida"
            ? `vencida há ${Math.abs(item.daysRemaining ?? 0)} dia(s)`
            : "sem registro de execução";
    row.append(
      el("td", item.activity.label),
      el("td", `${item.activity.intervalDays} dias`),
      el("td", item.lastDoneIso ?? "—"),
      el("td", item.nextDueIso ?? "—"),
      el("td", situation, `situacao ${item.status}`),
    );
    maintenanceTable.appendChild(row);
  }
  pmocSection.appendChild(maintenanceTable);

  const reportButtons = el("div", undefined, "botoes");
  const download = el("button", "Gerar relatório PMOC (.md)");
  download.addEventListener("click", downloadReport);
  const preview = el("button", "Ver relatório na tela", "secundario");
  preview.addEventListener("click", () => {
    reportPreview = generateReport();
    render();
  });
  reportButtons.append(download, preview);
  pmocSection.appendChild(reportButtons);
  if (reportPreview) {
    pmocSection.appendChild(el("pre", reportPreview, "relatorio"));
  }
  wrap.appendChild(pmocSection);

  // Norma em uma tabela
  const normSection = el("section", undefined, "painel");
  normSection.appendChild(el("h2", "Os padrões da ABNT NBR 17037:2023"));
  normSection.appendChild(
    el(
      "p",
      "A antiga Resolução RE nº 9/2003 da ANVISA foi revogada pela RDC nº 886/2024 e a referência técnica passou a ser a NBR 17037:2023 (ambientes não residenciais climatizados artificialmente). Os valores abaixo são os divulgados pela ABRAVA a partir da norma; a norma completa é documento da ABNT e deve ser consultada pelo responsável técnico.",
      "intro",
    ),
  );
  const normTable = el("table");
  normTable.tabIndex = 0;
  const normHead = el("tr");
  for (const heading of ["Parâmetro", "Valor de referência", "O que indica"]) {
    normHead.appendChild(el("th", heading));
  }
  normTable.appendChild(normHead);
  const normRows: Array<[string, string, string]> = [
    ["Temperatura do ar", "21 °C a 26 °C", "Conforto térmico e operação da climatização"],
    ["Umidade relativa", "35% a 65% (recomendado)", "Conforto; umidade alta favorece fungos"],
    ["Velocidade do ar", "até 0,20 m/s", "Corrente de ar sobre os ocupantes"],
    ["CO₂", "até 700 ppm acima do ar externo", "Renovação de ar em relação à ocupação"],
    ["PM2,5", "até 25 µg/m³ (média de 24 h)", "Partículas finas em suspensão"],
    ["PM10", "até 50 µg/m³ (média de 24 h)", "Poeira inalável em suspensão"],
    ["Fungos no ar", "até 750 UFC/m³, relação interior/exterior até 1,5", "Contaminação biológica (análise laboratorial)"],
  ];
  for (const [parameter, reference, meaning] of normRows) {
    const row = el("tr");
    row.append(el("td", parameter), el("td", reference), el("td", meaning));
    normTable.appendChild(row);
  }
  normSection.appendChild(normTable);
  wrap.appendChild(normSection);

  const footer = el("footer");
  footer.appendChild(
    el(
      "p",
      "Ar Puro é software livre (MIT), sem custo e sem coleta de dados: tudo roda no seu navegador. O simulador usa dados sintéticos determinísticos; nenhum dado real é enviado a lugar nenhum. O relatório apoia o acompanhamento do PMOC e não substitui o responsável técnico habilitado nem a análise laboratorial semestral.",
    ),
  );
  const footerLinks = el("p");
  const repoLink = el("a", "Código-fonte, firmware ESP32 e documentação no GitHub");
  repoLink.href = "https://github.com/ManoelVictorD/ar-puro";
  footerLinks.appendChild(repoLink);
  footer.appendChild(footerLinks);
  wrap.appendChild(footer);
  if (focusedId) document.getElementById(focusedId)?.focus({ preventScroll: true });
}

resetSimulation();

// Estado carregando (A95): inicialização concluída — remove o skeleton
// inicial do HTML (sem ele, a tela nunca fica presa em "Carregando…").
document.querySelector('[data-estado="carregando"]')?.remove();
