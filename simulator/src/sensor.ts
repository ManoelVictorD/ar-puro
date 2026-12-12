/**
 * Sensores simulados — o mesmo comportamento (com ruído, deriva e falha)
 * dos sensores do firmware, para testar a lógica completa sem hardware:
 *
 *  - SCD41 (Sensirion): CO2 fotoacústico (NDIR-like), temperatura e
 *    umidade. Precisão típica de CO2 ±(40 ppm + 5% da leitura).
 *  - PMS5003 (Plantower): PM1,0/PM2,5/PM10 por espalhamento de luz.
 *    Precisão típica ±10 µg/m³ abaixo de 100 µg/m³.
 *
 * Gerador pseudoaleatório com semente (determinístico): o mesmo cenário
 * produz a mesma série em qualquer máquina — é o que permite teste
 * reprodutível e demonstração estável. Nenhum dado real é usado.
 */

import type { AirReading } from "./standards.js";
import type { RoomConfig, RoomState } from "./room.js";

/** PRNG determinístico (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Ruído gaussiano aproximado (soma de uniformes), média 0, desvio ~1. */
function gaussian(random: () => number): number {
  // Soma de 4 uniformes centrada: desvio sqrt(4/12) ≈ 0,577.
  return (random() + random() + random() + random() - 2) / 0.577;
}

export interface SensorOptions {
  /** Semente do ruído (determinístico). */
  seed?: number;
  /**
   * Deriva de calibração do CO2, ppm/dia (sensor sem recalibração em ar
   * externo — o SCD41 tem autocalibração semanal; desligada, deriva).
   */
  co2DriftPpmPerDay?: number;
  /** Probabilidade de falha de leitura em cada amostra (0–1). */
  failureProbability?: number;
}

export class SimulatedSensor {
  private readonly random: () => number;
  private readonly driftPpmPerDay: number;
  private readonly failureProbability: number;

  constructor(options: SensorOptions = {}) {
    const seed = options.seed ?? 42;
    const drift = options.co2DriftPpmPerDay ?? 0;
    const failure = options.failureProbability ?? 0;
    if (!Number.isFinite(seed)) throw new RangeError("seed inválida");
    if (!Number.isFinite(drift) || Math.abs(drift) > 1000) {
      throw new RangeError("deriva de CO2 fora da faixa válida");
    }
    if (!Number.isFinite(failure) || failure < 0 || failure > 1) {
      throw new RangeError("probabilidade de falha fora da faixa válida (0–1)");
    }
    this.random = seededRandom(seed);
    this.driftPpmPerDay = drift;
    this.failureProbability = failure;
  }

  /**
   * Lê o estado "verdadeiro" do ambiente e devolve a leitura do sensor
   * (com ruído). Em falha, devolve NaNs — quem consome trata como falha
   * (fail-closed), nunca como conformidade.
   */
  read(config: RoomConfig, state: RoomState): AirReading {
    // Estado inválido vira leitura de falha (NaN), nunca número inventado.
    const stateOk = [
      state.temperatureC, state.relativeHumidityPct, state.co2Ppm,
      state.pm25UgM3, state.pm10UgM3, state.elapsedMinutes,
    ].every(Number.isFinite);
    if (!stateOk || this.random() < this.failureProbability) {
      return {
        temperatureC: Number.NaN,
        relativeHumidityPct: Number.NaN,
        co2Ppm: Number.NaN,
        co2OutdoorPpm: config.outdoorCo2Ppm,
        pm25UgM3: Number.NaN,
        pm10UgM3: Number.NaN,
      };
    }
    const driftPpm = this.driftPpmPerDay * (state.elapsedMinutes / (24 * 60));
    const co2Noise = gaussian(this.random) * (20 + state.co2Ppm * 0.025);
    return {
      temperatureC: round1(state.temperatureC + gaussian(this.random) * 0.2),
      relativeHumidityPct: clamp(
        Math.round(state.relativeHumidityPct + gaussian(this.random) * 1.5),
        0,
        100,
      ),
      co2Ppm: Math.max(0, Math.round(state.co2Ppm + co2Noise + driftPpm)),
      co2OutdoorPpm: config.outdoorCo2Ppm,
      // PM10 >= PM2,5 sempre: ruído correlacionado (PM2,5 é subconjunto).
      ...(() => {
        const pm25 = Math.max(0, Math.round(state.pm25UgM3 + gaussian(this.random) * 3));
        const pm10 = Math.max(pm25, Math.round(state.pm10UgM3 + gaussian(this.random) * 4));
        return { pm25UgM3: pm25, pm10UgM3: pm10 };
      })(),
    };
  }
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Calibração em ar externo (FRC do SCD41): corrige a leitura interna pela
 * referência externa conhecida. Devolve o offset a aplicar nas próximas
 * leituras. Referência inválida é rejeitada — calibrar com lixo é pior
 * que não calibrar.
 */
export function outdoorCalibrationOffsetPpm(
  sensorReadingOutdoorPpm: number,
  referenceOutdoorPpm: number,
): number {
  for (const [name, value] of [
    ["leitura do sensor", sensorReadingOutdoorPpm],
    ["referência externa", referenceOutdoorPpm],
  ] as const) {
    if (!Number.isFinite(value) || value < 300 || value > 2000) {
      throw new RangeError(`${name} fora da faixa de calibração (300–2000 ppm): ${value}`);
    }
  }
  return referenceOutdoorPpm - sensorReadingOutdoorPpm;
}
