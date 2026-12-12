/**
 * Padrões referenciais de qualidade do ar interior — ABNT NBR 17037:2023
 * ("Qualidade do ar interior em ambientes não residenciais climatizados
 * artificialmente — Padrões referenciais").
 *
 * Contexto legal: a Lei 13.589/2018 obriga todo edifício de uso público e
 * coletivo com ambiente climatizado artificialmente a manter um PMOC
 * (Plano de Manutenção, Operação e Controle). O art. 3º manda obedecer aos
 * parâmetros de qualidade do ar da ANVISA e das normas da ABNT. A antiga
 * Resolução RE nº 9/2003 da ANVISA foi revogada pela RDC nº 886/2024
 * (vigente desde 25/07/2024) e a referência técnica passou a ser a
 * ABNT NBR 17037:2023 — é ela que este módulo codifica.
 *
 * Valores de referência codificados (divulgados pela ABRAVA a partir da
 * norma; a norma completa é documento pago da ABNT e deve ser consultada
 * pelo responsável técnico — este software não a substitui):
 *  - Temperatura do ar: 21 °C a 26 °C
 *  - Umidade relativa: 35% a 65% (faixa recomendada)
 *  - Velocidade do ar: até 0,20 m/s
 *  - CO2: até 700 ppm ACIMA da concentração do ar externo (indicador de
 *    renovação de ar, não de poluição química)
 *  - PM10: até 50 µg/m³ (média de 24 h)
 *  - PM2,5: até 25 µg/m³ (média de 24 h)
 *  - Fungos no ar: até 750 UFC/m³, relação interior/exterior até 1,5
 *    (medição laboratorial — fora do alcance do sensor; entra no PMOC
 *    como item de análise periódica, não como leitura contínua)
 *
 * Fail-closed (baseline A10): leitura inválida (NaN, fora da faixa física
 * do sensor, ausente) NUNCA vira "conforme" — vira "falha".
 */

export interface AirReading {
  /** Temperatura do ar, °C. */
  temperatureC: number;
  /** Umidade relativa, %. */
  relativeHumidityPct: number;
  /** CO2 interno, ppm. */
  co2Ppm: number;
  /** CO2 do ar externo (referência), ppm. */
  co2OutdoorPpm: number;
  /** Material particulado fino PM2,5, µg/m³. */
  pm25UgM3: number;
  /** Material particulado inalável PM10, µg/m³. */
  pm10UgM3: number;
  /** Velocidade do ar, m/s (opcional — nem toda instalação mede). */
  airVelocityMs?: number;
}

export type ParameterId =
  | "temperatura"
  | "umidade"
  | "co2"
  | "pm25"
  | "pm10"
  | "velocidade";

export type ParameterStatus = "conforme" | "atencao" | "fora" | "falha";

export interface ParameterVerdict {
  id: ParameterId;
  label: string;
  /** Valor medido formatado para exibição (pt-BR). */
  valueLabel: string;
  /** Referência da norma, em texto. */
  referenceLabel: string;
  status: ParameterStatus;
  /** Explicação em linguagem simples do que o desvio significa. */
  explanation: string;
}

export const NBR_17037 = {
  temperatureMinC: 21,
  temperatureMaxC: 26,
  humidityMinPct: 35,
  humidityMaxPct: 65,
  airVelocityMaxMs: 0.2,
  co2DeltaMaxPpm: 700,
  pm25MaxUgM3: 25,
  pm10MaxUgM3: 50,
  fungiMaxUfcM3: 750,
  fungiIndoorOutdoorMax: 1.5,
} as const;

/** Faixas físicas plausíveis dos sensores (SCD41 + PMS5003). Fora disso é falha. */
export const SENSOR_RANGES = {
  temperatureC: { min: -10, max: 60 },
  relativeHumidityPct: { min: 0, max: 100 },
  co2Ppm: { min: 0, max: 5000 },
  pmUgM3: { min: 0, max: 1000 },
  airVelocityMs: { min: 0, max: 5 },
} as const;

function isFiniteIn(value: number, min: number, max: number): boolean {
  return Number.isFinite(value) && value >= min && value <= max;
}

export function isPlausibleReading(reading: AirReading): boolean {
  if (!reading || typeof reading !== "object") return false;
  return (
    isFiniteIn(reading.temperatureC, SENSOR_RANGES.temperatureC.min, SENSOR_RANGES.temperatureC.max) &&
    isFiniteIn(reading.relativeHumidityPct, SENSOR_RANGES.relativeHumidityPct.min, SENSOR_RANGES.relativeHumidityPct.max) &&
    // CO2 interno perto de zero ou externo absurdo é falha de sensor,
    // não "renovação excelente": faixa física do ar ambiente.
    isFiniteIn(reading.co2Ppm, 300, SENSOR_RANGES.co2Ppm.max) &&
    isFiniteIn(reading.co2OutdoorPpm, 300, 2000) &&
    isFiniteIn(reading.pm25UgM3, SENSOR_RANGES.pmUgM3.min, SENSOR_RANGES.pmUgM3.max) &&
    isFiniteIn(reading.pm10UgM3, SENSOR_RANGES.pmUgM3.min, SENSOR_RANGES.pmUgM3.max) &&
    // PM2,5 é subconjunto do PM10: maior que ele é leitura impossível.
    reading.pm25UgM3 <= reading.pm10UgM3 &&
    (reading.airVelocityMs === undefined ||
      isFiniteIn(reading.airVelocityMs, SENSOR_RANGES.airVelocityMs.min, SENSOR_RANGES.airVelocityMs.max))
  );
}

const fmt = (value: number, digits = 0): string =>
  value.toLocaleString("pt-BR", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });

/**
 * Classifica cada parâmetro. "atencao" = dentro do limite, mas a menos de
 * 10% da margem (ou a até 1 unidade da borda, para faixas) — é o aviso
 * antes de virar não conformidade no relatório do PMOC.
 */
export function classifyReading(reading: AirReading): ParameterVerdict[] {
  if (!isPlausibleReading(reading)) {
    const ids: ParameterId[] = ["temperatura", "umidade", "co2", "pm25", "pm10"];
    if (reading && typeof reading === "object" && reading.airVelocityMs !== undefined) {
      ids.push("velocidade");
    }
    return ids.map(
      (id) => ({
        id,
        label: labelOf(id),
        valueLabel: "sem leitura válida",
        referenceLabel: referenceOf(id),
        status: "falha" as ParameterStatus,
        explanation:
          "O sensor não entregou uma leitura válida. Falha de medição nunca é tratada como conformidade: verifique o sensor e registre a ocorrência no PMOC.",
      }),
    );
  }

  const verdicts: ParameterVerdict[] = [];

  // Temperatura — faixa 21–26 °C.
  {
    const v = reading.temperatureC;
    const { temperatureMinC: min, temperatureMaxC: max } = NBR_17037;
    const status: ParameterStatus =
      v < min || v > max ? "fora" : v <= min + 0.5 || v >= max - 0.5 ? "atencao" : "conforme";
    verdicts.push({
      id: "temperatura",
      label: labelOf("temperatura"),
      valueLabel: `${fmt(v, 1)} °C`,
      referenceLabel: referenceOf("temperatura"),
      status,
      explanation:
        status === "fora"
          ? v < min
            ? "Ambiente frio demais para a faixa de conforto da norma — verifique o setpoint e a carga térmica."
            : "Ambiente quente demais para a faixa da norma — verifique capacidade do equipamento, filtros e carga térmica."
          : "Temperatura dentro da faixa de conforto da norma.",
    });
  }

  // Umidade relativa — faixa recomendada 35–65%.
  {
    const v = reading.relativeHumidityPct;
    const { humidityMinPct: min, humidityMaxPct: max } = NBR_17037;
    const status: ParameterStatus =
      v < min || v > max ? "fora" : v <= min + 3 || v >= max - 3 ? "atencao" : "conforme";
    verdicts.push({
      id: "umidade",
      label: labelOf("umidade"),
      valueLabel: `${fmt(v)}%`,
      referenceLabel: referenceOf("umidade"),
      status,
      explanation:
        status === "fora"
          ? v < min
            ? "Ar seco: resseca vias aéreas e olhos. Considere umidificação ou reduzir a desumidificação do sistema."
            : "Umidade alta favorece fungos e ácaros. Verifique bandeja, dreno, serpentina e renovação de ar."
          : "Umidade dentro da faixa recomendada.",
    });
  }

  // CO2 — até 700 ppm acima do ar externo (renovação de ar).
  {
    const delta = reading.co2Ppm - reading.co2OutdoorPpm;
    const max = NBR_17037.co2DeltaMaxPpm;
    const status: ParameterStatus =
      delta > max ? "fora" : delta > max * 0.85 ? "atencao" : "conforme";
    verdicts.push({
      id: "co2",
      label: labelOf("co2"),
      valueLabel: `${fmt(reading.co2Ppm)} ppm (+${fmt(Math.max(0, delta))} sobre o externo)`,
      referenceLabel: referenceOf("co2"),
      status,
      explanation:
        status === "fora"
          ? "CO2 alto indica renovação de ar insuficiente para a ocupação: o ar está sendo respirado de novo. Aumente a vazão de ar externo ou reduza a ocupação."
          : status === "atencao"
            ? "Renovação de ar perto do limite para esta ocupação."
            : "Renovação de ar suficiente para a ocupação atual.",
    });
  }

  // PM2,5 e PM10 — médias de 24 h na norma; a leitura instantânea é o
  // indicador operacional (acima do limite, investigar a fonte).
  for (const [id, value, max] of [
    ["pm25", reading.pm25UgM3, NBR_17037.pm25MaxUgM3],
    ["pm10", reading.pm10UgM3, NBR_17037.pm10MaxUgM3],
  ] as const) {
    const status: ParameterStatus =
      value > max ? "fora" : value > max * 0.8 ? "atencao" : "conforme";
    verdicts.push({
      id,
      label: labelOf(id),
      valueLabel: `${fmt(value)} µg/m³`,
      referenceLabel: referenceOf(id),
      status,
      explanation:
        status === "fora"
          ? id === "pm25"
            ? "Partículas finas acima da referência (média de 24 h). Verifique filtros, captação de ar externo e fontes internas (impressoras, cozinha, obra)."
            : "Poeira inalável acima da referência (média de 24 h). Verifique filtros, limpeza de dutos e vedação de portas/janelas."
          : "Partículas dentro da referência.",
    });
  }

  // Velocidade do ar — só quando medida.
  if (reading.airVelocityMs !== undefined) {
    const v = reading.airVelocityMs;
    const max = NBR_17037.airVelocityMaxMs;
    const status: ParameterStatus =
      v > max ? "fora" : v > max * 0.85 ? "atencao" : "conforme";
    verdicts.push({
      id: "velocidade",
      label: labelOf("velocidade"),
      valueLabel: `${fmt(v, 2)} m/s`,
      referenceLabel: referenceOf("velocidade"),
      status,
      explanation:
        status === "fora"
          ? "Corrente de ar acima do limite sobre os ocupantes — ajuste difusores e vazão."
          : "Velocidade do ar dentro do limite.",
    });
  }

  return verdicts;
}

export function labelOf(id: ParameterId): string {
  switch (id) {
    case "temperatura":
      return "Temperatura";
    case "umidade":
      return "Umidade relativa";
    case "co2":
      return "CO₂ (renovação de ar)";
    case "pm25":
      return "PM2,5 (partículas finas)";
    case "pm10":
      return "PM10 (poeira inalável)";
    case "velocidade":
      return "Velocidade do ar";
  }
}

export function referenceOf(id: ParameterId): string {
  switch (id) {
    case "temperatura":
      return "21 °C a 26 °C";
    case "umidade":
      return "35% a 65%";
    case "co2":
      return "até 700 ppm acima do ar externo";
    case "pm25":
      return "até 25 µg/m³ (média 24 h)";
    case "pm10":
      return "até 50 µg/m³ (média 24 h)";
    case "velocidade":
      return "até 0,20 m/s";
  }
}

export type OverallStatus = "conforme" | "atencao" | "nao-conforme" | "falha";

/** Veredito geral: o pior parâmetro manda. Falha de sensor nunca libera. */
export function overallStatus(verdicts: ParameterVerdict[]): OverallStatus {
  if (verdicts.length === 0) return "falha";
  if (verdicts.some((v) => v.status === "falha")) return "falha";
  if (verdicts.some((v) => v.status === "fora")) return "nao-conforme";
  if (verdicts.some((v) => v.status === "atencao")) return "atencao";
  return "conforme";
}

/**
 * Índice de qualidade do ar interno (0–100) para leitura rápida do painel:
 * 100 = todos os parâmetros no centro da faixa; cada desvio desconta de
 * forma proporcional à distância do limite. É um indicador operacional do
 * ar-puro — NÃO é um índice da norma (a norma trabalha com limites por
 * parâmetro, e é o veredito por parâmetro que vale para o PMOC).
 */
export function airQualityIndex(reading: AirReading): number {
  if (!isPlausibleReading(reading)) return 0;
  const penalties: number[] = [];

  const rangePenalty = (v: number, min: number, max: number): number => {
    if (v >= min && v <= max) {
      const center = (min + max) / 2;
      const half = (max - min) / 2;
      return (Math.abs(v - center) / half) * 10; // até 10 dentro da faixa
    }
    const excess = v < min ? min - v : v - max;
    return 25 + Math.min(75, (excess / (max - min)) * 100);
  };
  const capPenalty = (v: number, max: number): number =>
    v <= max ? (v / max) * 15 : 25 + Math.min(75, ((v - max) / max) * 60);

  penalties.push(rangePenalty(reading.temperatureC, NBR_17037.temperatureMinC, NBR_17037.temperatureMaxC));
  penalties.push(rangePenalty(reading.relativeHumidityPct, NBR_17037.humidityMinPct, NBR_17037.humidityMaxPct));
  penalties.push(capPenalty(Math.max(0, reading.co2Ppm - reading.co2OutdoorPpm), NBR_17037.co2DeltaMaxPpm));
  penalties.push(capPenalty(reading.pm25UgM3, NBR_17037.pm25MaxUgM3));
  penalties.push(capPenalty(reading.pm10UgM3, NBR_17037.pm10MaxUgM3));
  if (reading.airVelocityMs !== undefined) {
    penalties.push(capPenalty(reading.airVelocityMs, NBR_17037.airVelocityMaxMs));
  }

  const worst = Math.max(...penalties);
  const mean = penalties.reduce((a, b) => a + b, 0) / penalties.length;
  const score = 100 - (worst * 0.7 + mean * 0.3);
  return Math.max(0, Math.min(100, Math.round(score)));
}
