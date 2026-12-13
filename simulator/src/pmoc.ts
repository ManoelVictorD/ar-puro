/**
 * Relatório PMOC — Plano de Manutenção, Operação e Controle
 * (Lei 13.589/2018; conteúdo mínimo da Portaria GM/MS nº 3.523/1998,
 * art. 6º; parâmetros da ABNT NBR 17037:2023).
 *
 * O PMOC de papel que ninguém lê é a dor: a fiscalização pede, o
 * responsável técnico assina, e entre uma visita e outra ninguém sabe se
 * o ar esteve dentro da norma. Este módulo transforma as leituras
 * contínuas + o inventário de equipamentos + o calendário de manutenção
 * em um relatório auditável: conformidade por parâmetro (% do tempo
 * dentro da referência, médias de 24 h de partículas), atividades
 * vencidas/a vencer e recomendações derivadas dos desvios observados.
 *
 * Limite honesto: este relatório apoia o PMOC — não substitui o
 * responsável técnico habilitado nem a análise laboratorial semestral
 * (fungos/bactérias), que entra aqui como item de calendário.
 */

import {
  classifyReading,
  isPlausibleReading,
  NBR_17037,
  type AirReading,
  type ParameterId,
} from "./standards.js";

export interface Equipment {
  /** Identificação no inventário (ex.: "SPLIT-01"). */
  tag: string;
  /** Tipo: split, cassete, piso-teto, VRF, fancoil, self contained… */
  type: string;
  /** Ambiente atendido. */
  room: string;
  /** Capacidade, BTU/h. */
  capacityBtuPerHour: number;
}

export type MaintenanceActivityId =
  | "filtros"
  | "bandeja-dreno"
  | "serpentina"
  | "ventiladores"
  | "dutos"
  | "captacao-ar-externo"
  | "analise-laboratorial"
  | "calibracao-sensores";

export interface MaintenanceActivity {
  id: MaintenanceActivityId;
  label: string;
  /** Periodicidade em dias. */
  intervalDays: number;
  /** Base normativa/prática da periodicidade. */
  basis: string;
}

/**
 * Periodicidades de referência do plano. A Portaria 3.523/1998 exige que o
 * PMOC descreva atividades e periodicidade; os intervalos abaixo são a
 * prática consolidada do setor (filtros mensais em uso contínuo, análise
 * laboratorial semestral) — o responsável técnico ajusta ao sistema real.
 */
export const MAINTENANCE_PLAN: MaintenanceActivity[] = [
  {
    id: "filtros",
    label: "Limpeza ou troca dos filtros de ar",
    intervalDays: 30,
    basis: "Portaria GM/MS 3.523/1998 (componentes do sistema); prática do setor em uso contínuo",
  },
  {
    id: "bandeja-dreno",
    label: "Limpeza de bandeja e verificação do dreno",
    intervalDays: 30,
    basis: "Portaria GM/MS 3.523/1998 — controle de fungos e bactérias",
  },
  {
    id: "serpentina",
    label: "Limpeza da serpentina (evaporadora/condensadora)",
    intervalDays: 90,
    basis: "Prática do setor; eficiência e qualidade do ar",
  },
  {
    id: "ventiladores",
    label: "Verificação de ventiladores e motores",
    intervalDays: 90,
    basis: "Prática do setor",
  },
  {
    id: "captacao-ar-externo",
    label: "Inspeção da captação de ar externo (renovação)",
    intervalDays: 90,
    basis: "NBR 17037:2023 — renovação de ar (CO2 como indicador)",
  },
  {
    id: "dutos",
    label: "Inspeção e limpeza de dutos (quando houver)",
    intervalDays: 180,
    basis: "Prática do setor; Portaria 3.523/1998",
  },
  {
    id: "analise-laboratorial",
    label: "Análise laboratorial do ar (fungos ≤ 750 UFC/m³, relação I/E ≤ 1,5)",
    intervalDays: 180,
    basis: "NBR 17037:2023 — parâmetro biológico, medição laboratorial",
  },
  {
    id: "calibracao-sensores",
    label: "Calibração dos sensores (CO2 em ar externo, PM por comparação)",
    intervalDays: 180,
    basis: "Boa prática de medição contínua; autocalibração do SCD41",
  },
];

export interface MaintenanceRecord {
  activityId: MaintenanceActivityId;
  /** Data da última execução (ISO yyyy-mm-dd) ou null se nunca executada. */
  lastDoneIso: string | null;
}

export interface MaintenanceStatus {
  activity: MaintenanceActivity;
  lastDoneIso: string | null;
  /** Próxima data devida (ISO) ou null se nunca executada. */
  nextDueIso: string | null;
  status: "em-dia" | "vence-em-breve" | "vencida" | "nunca-executada";
  /** Dias até vencer (negativo = dias de atraso); null se nunca executada. */
  daysRemaining: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function parseIsoDate(iso: string): number {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) throw new RangeError(`data ISO inválida: ${iso}`);
  const ms = Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  // Ida-e-volta: 2026-02-30 não pode virar 2026-03-02 em silêncio.
  if (!Number.isFinite(ms) || toIsoDate(ms) !== iso) {
    throw new RangeError(`data inexistente: ${iso}`);
  }
  return ms;
}

/** Escapa texto livre para Markdown: sem injeção de título/tabela/HTML. */
export function escapeMarkdown(text: string): string {
  return String(text ?? "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\|/g, "\\|")
    // Link/imagem/código (auditoria 13/12): nome livre não vira link
    // clicável, imagem de rastreio nem trecho de código no .md baixado.
    .replace(/([\[\]()!`])/g, "\\$1")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/&(?!(lt|gt);)/g, "&amp;")
    .replace(/^\s*#/, "\\#")
    .trim();
}

function toIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

export function maintenanceStatus(
  records: MaintenanceRecord[],
  todayIso: string,
): MaintenanceStatus[] {
  const today = parseIsoDate(todayIso);
  const byId = new Map<MaintenanceActivityId, string | null>();
  for (const record of records) {
    if (byId.has(record.activityId)) {
      throw new RangeError(`atividade duplicada no registro: ${record.activityId}`);
    }
    if (record.lastDoneIso !== null && parseIsoDate(record.lastDoneIso) > today) {
      throw new RangeError(`última execução no futuro: ${record.activityId} ${record.lastDoneIso}`);
    }
    byId.set(record.activityId, record.lastDoneIso);
  }
  return MAINTENANCE_PLAN.map((activity) => {
    const lastDoneIso = byId.get(activity.id) ?? null;
    if (lastDoneIso === null) {
      return {
        activity,
        lastDoneIso: null,
        nextDueIso: null,
        status: "nunca-executada" as const,
        daysRemaining: null,
      };
    }
    const nextDue = parseIsoDate(lastDoneIso) + activity.intervalDays * DAY_MS;
    const daysRemaining = Math.round((nextDue - today) / DAY_MS);
    return {
      activity,
      lastDoneIso,
      nextDueIso: toIsoDate(nextDue),
      status:
        daysRemaining < 0
          ? ("vencida" as const)
          : daysRemaining <= 7
            ? ("vence-em-breve" as const)
            : ("em-dia" as const),
      daysRemaining,
    };
  });
}

export interface TimedReading {
  /** Instante da leitura, minutos desde o início do período. */
  atMinute: number;
  reading: AirReading;
}

export interface ParameterCompliance {
  id: ParameterId;
  /** % do tempo observado dentro da referência (conforme + atenção). */
  pctWithinReference: number;
  /** % das leituras válidas fora da referência. */
  pctOutOfReference: number;
  /** Média do período (na unidade do parâmetro; CO2 = delta sobre o externo). */
  mean: number;
  /** Pior valor do período (máximo, ou mínimo para umidade quando o desvio é para baixo). */
  worst: number;
}

export interface ComplianceSummary {
  totalReadings: number;
  validReadings: number;
  /** % de leituras inválidas (falha de sensor) — registrado, nunca escondido. */
  pctSensorFailure: number;
  perParameter: ParameterCompliance[];
  /** Média de 24 h de PM2,5/PM10 na janela final (referência da norma). */
  pm25Mean24h: number | null;
  pm10Mean24h: number | null;
  /** Cobertura temporal da janela de 24 h, % (média exige >= 75%). */
  pmMean24hCoveragePct: number;
}

function parameterValue(id: ParameterId, reading: AirReading): number {
  switch (id) {
    case "temperatura":
      return reading.temperatureC;
    case "umidade":
      return reading.relativeHumidityPct;
    case "co2":
      return reading.co2Ppm - reading.co2OutdoorPpm;
    case "pm25":
      return reading.pm25UgM3;
    case "pm10":
      return reading.pm10UgM3;
    case "velocidade":
      return reading.airVelocityMs ?? Number.NaN;
  }
}

export function complianceSummary(readings: TimedReading[]): ComplianceSummary {
  const total = readings.length;
  // Ordena por tempo e pondera cada leitura pelo intervalo desde a
  // anterior (a leitura representa o período que a precede): conformidade
  // é % do TEMPO, não % da contagem de leituras.
  const ordered = [...readings]
    .filter((r) => Number.isFinite(r.atMinute))
    .sort((a, b) => a.atMinute - b.atMinute);
  const weights = ordered.map((r, i) => {
    if (i > 0) return Math.max(0, r.atMinute - (ordered[i - 1]?.atMinute ?? r.atMinute));
    const next = ordered[1];
    return next ? Math.max(0, next.atMinute - r.atMinute) : 1;
  });
  const validIdx = ordered
    .map((r, i) => ({ r, weight: weights[i] ?? 0 }))
    .filter(({ r }) => isPlausibleReading(r.reading));
  const valid = validIdx.map(({ r }) => r);
  const ids: ParameterId[] = ["temperatura", "umidade", "co2", "pm25", "pm10"];

  const perParameter = ids.map((id) => {
    let within = 0;
    let out = 0;
    let weightedSum = 0;
    let worst = Number.NEGATIVE_INFINITY;
    let worstLow = Number.POSITIVE_INFINITY;
    for (const { r: { reading }, weight } of validIdx) {
      const verdict = classifyReading(reading).find((v) => v.id === id);
      if (!verdict) continue;
      if (verdict.status === "fora") out += weight;
      else within += weight;
      const value = parameterValue(id, reading);
      weightedSum += value * weight;
      if (value > worst) worst = value;
      if (value < worstLow) worstLow = value;
    }
    const counted = within + out;
    return {
      id,
      pctWithinReference: counted === 0 ? 0 : (within / counted) * 100,
      pctOutOfReference: counted === 0 ? 0 : (out / counted) * 100,
      mean: counted === 0 ? 0 : weightedSum / counted,
      worst:
        id === "umidade"
          ? counted === 0
            ? 0
            : Math.abs(worstLow - NBR_17037.humidityMinPct) >
                Math.abs(worst - NBR_17037.humidityMaxPct)
              ? worstLow
              : worst
          : worst === Number.NEGATIVE_INFINITY
            ? 0
            : worst,
    };
  });

  // Média de 24 h: janela (fim-1440, fim], ponderada por tempo e só
  // reportada com cobertura mínima de 75% da janela — uma leitura só
  // não é "média de 24 h".
  const lastMinute = ordered.reduce((max, r) => Math.max(max, r.atMinute), 0);
  const windowStart = lastMinute - 24 * 60;
  let coveredMinutes = 0;
  let pm25Weighted = 0;
  let pm10Weighted = 0;
  ordered.forEach((r, i) => {
    if (r.atMinute <= windowStart || !isPlausibleReading(r.reading)) return;
    const weight = Math.min(weights[i] ?? 0, r.atMinute - windowStart);
    coveredMinutes += weight;
    pm25Weighted += r.reading.pm25UgM3 * weight;
    pm10Weighted += r.reading.pm10UgM3 * weight;
  });
  const coveragePct = Math.min(100, (coveredMinutes / (24 * 60)) * 100);
  const hasCoverage = coveragePct >= 75 && coveredMinutes > 0;

  return {
    totalReadings: total,
    validReadings: valid.length,
    pctSensorFailure: total === 0 ? 100 : ((total - valid.length) / total) * 100,
    perParameter,
    pm25Mean24h: hasCoverage ? pm25Weighted / coveredMinutes : null,
    pm10Mean24h: hasCoverage ? pm10Weighted / coveredMinutes : null,
    pmMean24hCoveragePct: coveragePct,
  };
}

export interface PmocReportInput {
  establishment: string;
  address: string;
  /** Responsável técnico (nome + registro), como constará no plano. */
  responsibleTechnician: string;
  equipment: Equipment[];
  readings: TimedReading[];
  maintenance: MaintenanceRecord[];
  /** Data do relatório (ISO yyyy-mm-dd). */
  reportDateIso: string;
  /** Rótulo do período coberto pelas leituras (ex.: "01–07/12/2026"). */
  periodLabel: string;
}

export interface PmocReport {
  input: PmocReportInput;
  compliance: ComplianceSummary;
  maintenance: MaintenanceStatus[];
  /** Capacidade total instalada, BTU/h e TR (1 TR = 12.000 BTU/h). */
  totalCapacityBtuPerHour: number;
  totalCapacityTr: number;
  /**
   * Acima de 5 TR (60.000 BTU/h) a Portaria 3.523/1998 exige responsável
   * técnico habilitado mantido pelo proprietário/locatário/preposto.
   */
  requiresResponsibleTechnician: boolean;
  recommendations: string[];
}

export function buildPmocReport(input: PmocReportInput): PmocReport {
  parseIsoDate(input.reportDateIso);
  for (const item of input.equipment) {
    if (
      !item.tag.trim() ||
      !Number.isFinite(item.capacityBtuPerHour) ||
      item.capacityBtuPerHour <= 0 ||
      item.capacityBtuPerHour > 10_000_000
    ) {
      throw new RangeError(`equipamento inválido no inventário: ${item.tag}`);
    }
  }
  const compliance = complianceSummary(input.readings);
  const maintenance = maintenanceStatus(input.maintenance, input.reportDateIso);
  const totalCapacityBtuPerHour = input.equipment.reduce(
    (acc, item) => acc + item.capacityBtuPerHour,
    0,
  );

  const recommendations: string[] = [];
  const byId = new Map(compliance.perParameter.map((p) => [p.id, p]));
  const co2 = byId.get("co2");
  if (co2 && co2.pctOutOfReference > 5) {
    recommendations.push(
      `Renovação de ar insuficiente em ${co2.pctOutOfReference.toFixed(0)}% do período (CO2 acima de externo + 700 ppm): aumentar a vazão de ar externo, verificar a captação e conferir se a ocupação real corresponde ao projeto.`,
    );
  }
  const pm25 = byId.get("pm25");
  if (pm25 && (pm25.pctOutOfReference > 5 || (compliance.pm25Mean24h ?? 0) > NBR_17037.pm25MaxUgM3)) {
    recommendations.push(
      "PM2,5 acima da referência: revisar classe e estado dos filtros, vedação de portas/janelas e fontes internas de partículas finas.",
    );
  }
  const humidity = byId.get("umidade");
  if (humidity && humidity.pctOutOfReference > 10) {
    recommendations.push(
      "Umidade fora da faixa recomendada (35–65%) em parcela relevante do período: verificar bandeja, dreno, serpentina e estratégia de desumidificação/umidificação.",
    );
  }
  const temperature = byId.get("temperatura");
  if (temperature && temperature.pctOutOfReference > 10) {
    recommendations.push(
      "Temperatura fora de 21–26 °C em parcela relevante do período: conferir setpoint, carga térmica e capacidade dos equipamentos do inventário.",
    );
  }
  for (const item of maintenance) {
    if (item.status === "vencida") {
      recommendations.push(
        `Atividade vencida há ${Math.abs(item.daysRemaining ?? 0)} dia(s): ${item.activity.label}. Executar e registrar no PMOC.`,
      );
    } else if (item.status === "nunca-executada") {
      recommendations.push(
        `Atividade sem registro de execução: ${item.activity.label}. Programar a primeira execução e registrar.`,
      );
    }
  }
  if (compliance.pctSensorFailure > 5) {
    recommendations.push(
      `Falha de sensor em ${compliance.pctSensorFailure.toFixed(0)}% das leituras: sem medição não há prova de conformidade — revisar alimentação, fiação e calibração.`,
    );
  }
  if (recommendations.length === 0) {
    recommendations.push(
      "Nenhum desvio relevante no período. Manter o calendário de manutenção e a análise laboratorial semestral.",
    );
  }

  return {
    input,
    compliance,
    maintenance,
    totalCapacityBtuPerHour,
    totalCapacityTr: totalCapacityBtuPerHour / 12_000,
    requiresResponsibleTechnician: totalCapacityBtuPerHour > 60_000,
    recommendations,
  };
}

const fmt = (value: number, digits = 0): string =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/** Relatório em Markdown — o documento que vai para a pasta do PMOC. */
export function pmocReportMarkdown(report: PmocReport): string {
  const { input, compliance } = report;
  const lines: string[] = [];
  lines.push(`# Relatório de acompanhamento do PMOC — ${escapeMarkdown(input.establishment)}`);
  lines.push("");
  lines.push(`- **Endereço:** ${escapeMarkdown(input.address)}`);
  lines.push(`- **Responsável técnico:** ${escapeMarkdown(input.responsibleTechnician)}`);
  lines.push(`- **Data do relatório:** ${input.reportDateIso}`);
  lines.push(`- **Período das leituras:** ${escapeMarkdown(input.periodLabel)}`);
  lines.push(
    `- **Base legal e técnica:** Lei 13.589/2018 (PMOC obrigatório); Portaria GM/MS 3.523/1998 (conteúdo do plano); ABNT NBR 17037:2023 (padrões referenciais — a RE ANVISA 9/2003 foi revogada pela RDC 886/2024).`,
  );
  lines.push("");
  lines.push("## 1. Inventário dos sistemas de climatização");
  lines.push("");
  lines.push("| TAG | Tipo | Ambiente | Capacidade (BTU/h) |");
  lines.push("|---|---|---|---:|");
  for (const item of input.equipment) {
    lines.push(
      `| ${escapeMarkdown(item.tag)} | ${escapeMarkdown(item.type)} | ${escapeMarkdown(item.room)} | ${fmt(item.capacityBtuPerHour)} |`,
    );
  }
  lines.push("");
  lines.push(
    `Capacidade total instalada: **${fmt(report.totalCapacityBtuPerHour)} BTU/h (${fmt(report.totalCapacityTr, 1)} TR)**.` +
      (report.requiresResponsibleTechnician
        ? " Acima de 5 TR (60.000 BTU/h): a Portaria 3.523/1998 exige responsável técnico habilitado."
        : ""),
  );
  lines.push("");
  lines.push("## 2. Conformidade do ar interior no período (NBR 17037:2023)");
  lines.push("");
  lines.push(
    `Leituras: ${fmt(compliance.totalReadings)} no período, ${fmt(compliance.validReadings)} válidas ` +
      `(falha de sensor em ${fmt(compliance.pctSensorFailure, 1)}% — registrado, nunca tratado como conformidade).`,
  );
  lines.push("");
  lines.push("| Parâmetro | Referência | % dentro | % fora | Média | Pior valor |");
  lines.push("|---|---|---:|---:|---:|---:|");
  const labels: Record<ParameterId, [string, string, number]> = {
    temperatura: ["Temperatura", "21–26 °C", 1],
    umidade: ["Umidade relativa", "35–65%", 0],
    co2: ["CO2 sobre o externo", "até +700 ppm", 0],
    pm25: ["PM2,5", "até 25 µg/m³ (24 h)", 0],
    pm10: ["PM10", "até 50 µg/m³ (24 h)", 0],
    velocidade: ["Velocidade do ar", "até 0,20 m/s", 2],
  };
  for (const param of compliance.perParameter) {
    const [label, reference, digits] = labels[param.id];
    lines.push(
      `| ${label} | ${reference} | ${fmt(param.pctWithinReference, 1)}% | ${fmt(param.pctOutOfReference, 1)}% | ${fmt(param.mean, digits)} | ${fmt(param.worst, digits)} |`,
    );
  }
  lines.push("");
  if (compliance.pm25Mean24h !== null && compliance.pm10Mean24h !== null) {
    lines.push(
      `Médias de 24 h (janela final, cobertura de ${fmt(compliance.pmMean24hCoveragePct, 0)}%): PM2,5 **${fmt(compliance.pm25Mean24h, 1)} µg/m³** (referência 25) · PM10 **${fmt(compliance.pm10Mean24h, 1)} µg/m³** (referência 50).`,
    );
  } else {
    lines.push(
      `Médias de 24 h de partículas não reportadas: cobertura de apenas ${fmt(compliance.pmMean24hCoveragePct, 0)}% da janela de 24 h (mínimo de 75% para a média valer como média de 24 h).`,
    );
  }
  lines.push("");
  lines.push("## 3. Calendário de manutenção");
  lines.push("");
  lines.push("| Atividade | Periodicidade | Última execução | Próxima | Situação |");
  lines.push("|---|---|---|---|---|");
  for (const item of report.maintenance) {
    const situation =
      item.status === "em-dia"
        ? `em dia (faltam ${item.daysRemaining} dia(s))`
        : item.status === "vence-em-breve"
          ? `vence em ${item.daysRemaining} dia(s)`
          : item.status === "vencida"
            ? `**vencida há ${Math.abs(item.daysRemaining ?? 0)} dia(s)**`
            : "**sem registro de execução**";
    lines.push(
      `| ${item.activity.label} | ${item.activity.intervalDays} dias | ${item.lastDoneIso ?? "—"} | ${item.nextDueIso ?? "—"} | ${situation} |`,
    );
  }
  lines.push("");
  lines.push("## 4. Recomendações e ocorrências");
  lines.push("");
  for (const recommendation of report.recommendations) {
    lines.push(`- ${recommendation}`);
  }
  lines.push("");
  lines.push("## 5. Limites deste relatório");
  lines.push("");
  lines.push(
    "Este relatório é gerado a partir de medição contínua de baixo custo (CO2, temperatura, umidade e partículas) e apoia o acompanhamento do PMOC entre visitas. Ele não substitui o responsável técnico habilitado, a análise laboratorial semestral (fungos e bactérias) nem a leitura integral da ABNT NBR 17037:2023.",
  );
  lines.push("");
  lines.push("Gerado pelo ar-puro (software livre, MIT).");
  lines.push("");
  return lines.join("\n");
}
