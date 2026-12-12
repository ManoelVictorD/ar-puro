/**
 * Fuzz determinístico (baseline A46): entradas aleatórias — inclusive
 * hostis (NaN, Infinity, negativos, absurdos) — nunca quebram o núcleo
 * nem produzem "conforme" a partir de lixo. Semente fixa: reproduzível.
 */
import { describe, expect, it } from "vitest";
import { AlertEngine } from "./alerts.js";
import { complianceSummary } from "./pmoc.js";
import { initialRoomState, stepRoom, type RoomConfig } from "./room.js";
import { seededRandom } from "./sensor.js";
import {
  airQualityIndex,
  classifyReading,
  overallStatus,
  type AirReading,
} from "./standards.js";

function hostileNumber(random: () => number): number {
  const pick = random();
  if (pick < 0.1) return Number.NaN;
  if (pick < 0.15) return Number.POSITIVE_INFINITY;
  if (pick < 0.2) return Number.NEGATIVE_INFINITY;
  if (pick < 0.3) return -random() * 1000;
  if (pick < 0.4) return random() * 1_000_000;
  return random() * 3000;
}

describe("fuzz — classificação nunca libera lixo", () => {
  it("1.500 leituras hostis: sem exceção, sem conforme indevido", () => {
    const random = seededRandom(20261212);
    for (let i = 0; i < 1500; i += 1) {
      const reading: AirReading = {
        temperatureC: hostileNumber(random),
        relativeHumidityPct: hostileNumber(random),
        co2Ppm: hostileNumber(random),
        co2OutdoorPpm: hostileNumber(random),
        pm25UgM3: hostileNumber(random),
        pm10UgM3: hostileNumber(random),
      };
      const verdicts = classifyReading(reading);
      const overall = overallStatus(verdicts);
      const plausible =
        Number.isFinite(reading.temperatureC) &&
        reading.temperatureC >= -10 &&
        reading.temperatureC <= 60 &&
        Number.isFinite(reading.co2Ppm) &&
        reading.co2Ppm >= 0 &&
        reading.co2Ppm <= 5000;
      if (!plausible) expect(overall).toBe("falha");
      const index = airQualityIndex(reading);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThanOrEqual(100);
    }
  });

  it("motor de alertas aguenta série hostil sem exceção", () => {
    const random = seededRandom(99);
    const engine = new AlertEngine();
    for (let minute = 0; minute < 1000; minute += 1) {
      const reading: AirReading = {
        temperatureC: hostileNumber(random),
        relativeHumidityPct: hostileNumber(random),
        co2Ppm: hostileNumber(random),
        co2OutdoorPpm: 420,
        pm25UgM3: hostileNumber(random),
        pm10UgM3: hostileNumber(random),
      };
      const events = engine.ingest(reading, minute, "Ambiente de teste");
      for (const event of events) {
        expect(event.message.length).toBeGreaterThan(0);
        expect(event.message).not.toContain("NaN");
        expect(event.message).not.toContain("Infinity");
      }
    }
  });

  it("física do ambiente: entrada válida nunca produz NaN nem negativo", () => {
    const random = seededRandom(1234);
    for (let trial = 0; trial < 200; trial += 1) {
      const config: RoomConfig = {
        volumeM3: 10 + random() * 5000,
        airChangesPerHour: random() * 10,
        outdoorCo2Ppm: 350 + random() * 300,
        outdoorPm25UgM3: random() * 100,
        outdoorPm10UgM3: random() * 200,
        filterEfficiency: random(),
        recirculationPerHour: random() * 10,
        setpointC: 18 + random() * 10,
        operatingHumidityPct: 20 + random() * 60,
      };
      let state = initialRoomState(config);
      for (let step = 0; step < 50; step += 1) {
        state = stepRoom(
          config,
          state,
          {
            people: Math.floor(random() * 200),
            co2PerPersonLPerHour: 10 + random() * 80,
            pm25SourceUgPerHour: random() * 50000,
            pm10SourceUgPerHour: random() * 50000,
          },
          5,
        );
        expect(Number.isFinite(state.co2Ppm)).toBe(true);
        expect(state.co2Ppm).toBeGreaterThanOrEqual(0);
        expect(state.pm25UgM3).toBeGreaterThanOrEqual(0);
        expect(state.relativeHumidityPct).toBeGreaterThanOrEqual(0);
        expect(state.relativeHumidityPct).toBeLessThanOrEqual(100);
      }
    }
  });

  it("resumo de conformidade aguenta série hostil", () => {
    const random = seededRandom(555);
    const readings = Array.from({ length: 500 }, (_, i) => ({
      atMinute: i * 5,
      reading: {
        temperatureC: hostileNumber(random),
        relativeHumidityPct: hostileNumber(random),
        co2Ppm: hostileNumber(random),
        co2OutdoorPpm: 420,
        pm25UgM3: hostileNumber(random),
        pm10UgM3: hostileNumber(random),
      } satisfies AirReading,
    }));
    const summary = complianceSummary(readings);
    expect(summary.validReadings).toBeLessThanOrEqual(summary.totalReadings);
    for (const param of summary.perParameter) {
      expect(param.pctWithinReference + param.pctOutOfReference).toBeCloseTo(
        summary.validReadings === 0 ? 0 : 100,
        5,
      );
    }
  });
});
