/**
 * Física do ambiente climatizado — modelo de balanço de massa bem misturado
 * (well-mixed), o modelo padrão para estimar CO2 e partículas em ambientes
 * internos:
 *
 *   V · dC/dt = G + Q · (C_externo − C) − k · V · C
 *
 *  - V: volume do ambiente (m³)
 *  - G: geração interna (CO2 dos ocupantes; partículas de fontes internas)
 *  - Q: vazão de ar externo de renovação (m³/h) = ACH · V
 *  - k: remoção de primeira ordem (filtragem/recirculação para partículas;
 *       zero para CO2, que só sai com a renovação)
 *
 * A solução analítica por passo é exata para entradas constantes no passo:
 *   C(t+Δ) = C∞ + (C(t) − C∞) · e^(−λΔ),  λ = Q/V + k,  C∞ = (G + Q·C_ext)/(Q + kV)
 *
 * Temperatura e umidade seguem relaxação de primeira ordem rumo ao ponto
 * de operação do sistema de climatização, com carga dos ocupantes.
 *
 * Tudo determinístico e sem relógio: o chamador avança o tempo em passos.
 * Entradas inválidas são rejeitadas na fronteira (baseline A9/A10) —
 * o modelo nunca produz NaN a partir de entrada finita válida.
 */

export interface RoomConfig {
  /** Volume do ambiente, m³. */
  volumeM3: number;
  /** Trocas de ar externo por hora (renovação), 1/h. */
  airChangesPerHour: number;
  /** CO2 do ar externo, ppm. */
  outdoorCo2Ppm: number;
  /** PM2,5 do ar externo, µg/m³. */
  outdoorPm25UgM3: number;
  /** PM10 do ar externo, µg/m³. */
  outdoorPm10UgM3: number;
  /** Eficiência de filtragem do ar recirculado (0–1) p/ partículas. */
  filterEfficiency: number;
  /** Vazão de recirculação pelo filtro, em trocas/hora do volume. */
  recirculationPerHour: number;
  /** Setpoint de temperatura do sistema, °C. */
  setpointC: number;
  /** Umidade relativa de operação do sistema, %. */
  operatingHumidityPct: number;
}

export interface RoomState {
  co2Ppm: number;
  pm25UgM3: number;
  pm10UgM3: number;
  temperatureC: number;
  relativeHumidityPct: number;
  /** Minutos simulados desde o início. */
  elapsedMinutes: number;
}

export interface OccupancyInput {
  /** Número de ocupantes no passo. */
  people: number;
  /**
   * Geração de CO2 por pessoa, L/h. Referência: adulto em atividade leve
   * de escritório ≈ 18 L/h (0,30 L/min); sala de aula ≈ 15; academia pode
   * passar de 60. Valor configurável por cenário.
   */
  co2PerPersonLPerHour?: number;
  /** Fonte interna de PM2,5, µg/h (impressora, cozinha, obra…). */
  pm25SourceUgPerHour?: number;
  /** Fonte interna de PM10, µg/h (movimentação, poeira ressuspensa). */
  pm10SourceUgPerHour?: number;
}

export const DEFAULT_CO2_PER_PERSON_L_PER_HOUR = 18;

function requireFinite(name: string, value: number, min: number, max: number): void {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new RangeError(`${name} fora da faixa válida (${min}–${max}): ${value}`);
  }
}

export function validateRoomConfig(config: RoomConfig): void {
  requireFinite("volumeM3", config.volumeM3, 5, 100_000);
  requireFinite("airChangesPerHour", config.airChangesPerHour, 0, 30);
  requireFinite("outdoorCo2Ppm", config.outdoorCo2Ppm, 300, 2000);
  requireFinite("outdoorPm25UgM3", config.outdoorPm25UgM3, 0, 500);
  requireFinite("outdoorPm10UgM3", config.outdoorPm10UgM3, 0, 1000);
  requireFinite("filterEfficiency", config.filterEfficiency, 0, 1);
  requireFinite("recirculationPerHour", config.recirculationPerHour, 0, 30);
  requireFinite("setpointC", config.setpointC, 16, 30);
  requireFinite("operatingHumidityPct", config.operatingHumidityPct, 10, 90);
}

export function initialRoomState(config: RoomConfig): RoomState {
  validateRoomConfig(config);
  return {
    co2Ppm: config.outdoorCo2Ppm,
    pm25UgM3: config.outdoorPm25UgM3,
    pm10UgM3: config.outdoorPm10UgM3,
    temperatureC: config.setpointC,
    relativeHumidityPct: config.operatingHumidityPct,
    elapsedMinutes: 0,
  };
}

/**
 * CO2 de regime permanente (ppm) para uma ocupação constante:
 * C∞ = C_ext + G/Q. Sem renovação (Q=0), o CO2 sobe sem limite — retorna
 * Infinity de propósito, para o painel mostrar "sem regime" em vez de um
 * número falso.
 */
function validateOccupancy(occupancy: OccupancyInput): void {
  requireFinite("people", occupancy.people, 0, 100_000);
  if (!Number.isInteger(occupancy.people)) {
    throw new RangeError(`people deve ser inteiro: ${occupancy.people}`);
  }
  requireFinite(
    "co2PerPersonLPerHour",
    occupancy.co2PerPersonLPerHour ?? DEFAULT_CO2_PER_PERSON_L_PER_HOUR,
    1,
    300,
  );
  requireFinite("pm25SourceUgPerHour", occupancy.pm25SourceUgPerHour ?? 0, 0, 10_000_000);
  requireFinite("pm10SourceUgPerHour", occupancy.pm10SourceUgPerHour ?? 0, 0, 10_000_000);
}

export function steadyStateCo2Ppm(config: RoomConfig, occupancy: OccupancyInput): number {
  validateRoomConfig(config);
  validateOccupancy(occupancy);
  const q = config.airChangesPerHour * config.volumeM3; // m³/h
  if (q <= 0) return Number.POSITIVE_INFINITY;
  const generationM3PerHour =
    (occupancy.people * (occupancy.co2PerPersonLPerHour ?? DEFAULT_CO2_PER_PERSON_L_PER_HOUR)) / 1000;
  return config.outdoorCo2Ppm + (generationM3PerHour / q) * 1_000_000;
}

/**
 * Vazão de ar externo necessária (m³/h e por pessoa) para manter o CO2 no
 * limite da NBR 17037 (externo + 700 ppm) com a ocupação dada — a conta
 * que o responsável técnico faz para dimensionar a renovação.
 */
export function requiredOutdoorAir(
  occupancy: OccupancyInput,
  co2DeltaLimitPpm = 700,
): { totalM3PerHour: number; perPersonM3PerHour: number; perPersonLPerSecond: number } {
  validateOccupancy(occupancy);
  requireFinite("co2DeltaLimitPpm", co2DeltaLimitPpm, 50, 5000);
  const perPersonL = occupancy.co2PerPersonLPerHour ?? DEFAULT_CO2_PER_PERSON_L_PER_HOUR;
  requireFinite("co2PerPersonLPerHour", perPersonL, 1, 300);
  if (occupancy.people === 0) {
    return { totalM3PerHour: 0, perPersonM3PerHour: 0, perPersonLPerSecond: 0 };
  }
  // Q = G / ΔC  (G em m³/h, ΔC em fração volumétrica)
  const generationM3PerHour = (occupancy.people * perPersonL) / 1000;
  const total = generationM3PerHour / (co2DeltaLimitPpm / 1_000_000);
  const perPerson = total / occupancy.people;
  return {
    totalM3PerHour: total,
    perPersonM3PerHour: perPerson,
    perPersonLPerSecond: (perPerson * 1000) / 3600,
  };
}

function stepConcentration(
  current: number,
  generationPerHour: number, // na unidade de concentração × m³/h
  outdoor: number,
  config: RoomConfig,
  removalPerHour: number,
  dtHours: number,
): number {
  const q = config.airChangesPerHour * config.volumeM3;
  const lambda = config.airChangesPerHour + removalPerHour;
  if (lambda <= 0) {
    // Ambiente selado e sem remoção: acúmulo linear da geração.
    return current + (generationPerHour / config.volumeM3) * dtHours;
  }
  const steady =
    (generationPerHour + q * outdoor) / (q + removalPerHour * config.volumeM3);
  return steady + (current - steady) * Math.exp(-lambda * dtHours);
}

/** Avança o estado do ambiente por `dtMinutes` com ocupação constante. */
export function stepRoom(
  config: RoomConfig,
  state: RoomState,
  occupancy: OccupancyInput,
  dtMinutes: number,
): RoomState {
  validateRoomConfig(config);
  requireFinite("dtMinutes", dtMinutes, 0, 24 * 60);
  validateOccupancy(occupancy);
  // Estado corrompido não se propaga: NaN/Infinity no estado é rejeitado.
  requireFinite("state.co2Ppm", state.co2Ppm, 0, 100_000);
  requireFinite("state.pm25UgM3", state.pm25UgM3, 0, 100_000);
  requireFinite("state.pm10UgM3", state.pm10UgM3, 0, 100_000);
  requireFinite("state.temperatureC", state.temperatureC, -50, 80);
  requireFinite("state.relativeHumidityPct", state.relativeHumidityPct, 0, 100);
  requireFinite("state.elapsedMinutes", state.elapsedMinutes, 0, 100_000_000);
  const perPersonL = occupancy.co2PerPersonLPerHour ?? DEFAULT_CO2_PER_PERSON_L_PER_HOUR;
  const pm25Source = occupancy.pm25SourceUgPerHour ?? 0;
  const pm10Source = occupancy.pm10SourceUgPerHour ?? 0;

  const dtHours = dtMinutes / 60;

  // CO2: geração em ppm·m³/h (fração × 1e6).
  const co2Generation =
    ((occupancy.people * perPersonL) / 1000) * 1_000_000;
  const co2Ppm = stepConcentration(state.co2Ppm, co2Generation, config.outdoorCo2Ppm, config, 0, dtHours);

  // Partículas: remoção por filtragem da recirculação + deposição natural.
  const filtrationRemoval = config.recirculationPerHour * config.filterEfficiency;
  const pm25 = stepConcentration(
    state.pm25UgM3,
    pm25Source,
    config.outdoorPm25UgM3,
    config,
    filtrationRemoval + 0.1, // deposição ~0,1/h
    dtHours,
  );
  const pm10 = stepConcentration(
    state.pm10UgM3,
    pm10Source,
    config.outdoorPm10UgM3,
    config,
    filtrationRemoval + 0.3, // PM10 deposita mais rápido
    dtHours,
  );

  // Temperatura: relaxa rumo ao setpoint + ganho dos ocupantes
  // (~0,02 °C por pessoa em ambiente típico, teto de 2 °C).
  const occupantGainC = Math.min(2, occupancy.people * 0.02);
  const temperatureTarget = config.setpointC + occupantGainC;
  const temperatureC =
    temperatureTarget + (state.temperatureC - temperatureTarget) * Math.exp(-dtHours / 0.75);

  // Umidade: relaxa rumo à operação do sistema + vapor dos ocupantes
  // (~50 g/h por pessoa; efeito aproximado com teto).
  const humidityTarget = Math.min(
    85,
    config.operatingHumidityPct + Math.min(12, (occupancy.people * 50) / Math.max(30, config.volumeM3)),
  );
  const relativeHumidityPct =
    humidityTarget + (state.relativeHumidityPct - humidityTarget) * Math.exp(-dtHours / 1.5);

  return {
    co2Ppm: Math.max(0, co2Ppm),
    pm25UgM3: Math.max(0, pm25),
    pm10UgM3: Math.max(0, pm10),
    temperatureC,
    relativeHumidityPct: Math.max(0, Math.min(100, relativeHumidityPct)),
    elapsedMinutes: state.elapsedMinutes + dtMinutes,
  };
}
