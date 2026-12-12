import { describe, expect, it } from "vitest";
import { initialRoomState, stepRoom } from "./room.js";
import { scenarioById } from "./scenarios.js";
import { outdoorCalibrationOffsetPpm, SimulatedSensor } from "./sensor.js";
import { isPlausibleReading } from "./standards.js";

const office = scenarioById("escritorio");

describe("SimulatedSensor", () => {
  it("é determinístico com a mesma semente", () => {
    const state = initialRoomState(office.config);
    const a = new SimulatedSensor({ seed: 7 });
    const b = new SimulatedSensor({ seed: 7 });
    for (let i = 0; i < 20; i += 1) {
      expect(a.read(office.config, state)).toEqual(b.read(office.config, state));
    }
  });

  it("leituras ficam perto do estado verdadeiro (ruído de sensor real)", () => {
    let state = initialRoomState(office.config);
    for (let i = 0; i < 100; i += 1) state = stepRoom(office.config, state, office.occupancy, 5);
    const sensor = new SimulatedSensor({ seed: 3 });
    for (let i = 0; i < 50; i += 1) {
      const reading = sensor.read(office.config, state);
      expect(isPlausibleReading(reading)).toBe(true);
      expect(Math.abs(reading.co2Ppm - state.co2Ppm)).toBeLessThan(150);
      expect(Math.abs(reading.temperatureC - state.temperatureC)).toBeLessThan(1.5);
    }
  });

  it("falha injetada produz NaN (quem consome trata como falha)", () => {
    const sensor = new SimulatedSensor({ seed: 1, failureProbability: 1 });
    const reading = sensor.read(office.config, initialRoomState(office.config));
    expect(Number.isNaN(reading.co2Ppm)).toBe(true);
    expect(isPlausibleReading(reading)).toBe(false);
  });

  it("deriva de calibração acumula com o tempo", () => {
    const sensor = new SimulatedSensor({ seed: 5, co2DriftPpmPerDay: 30 });
    const state = { ...initialRoomState(office.config), elapsedMinutes: 10 * 24 * 60 };
    const readings = Array.from({ length: 30 }, () => sensor.read(office.config, state).co2Ppm);
    const mean = readings.reduce((a, b) => a + b, 0) / readings.length;
    expect(mean - state.co2Ppm).toBeGreaterThan(200); // ~300 ppm de deriva em 10 dias
  });

  it("opções inválidas são rejeitadas", () => {
    expect(() => new SimulatedSensor({ failureProbability: 2 })).toThrow(RangeError);
    expect(() => new SimulatedSensor({ co2DriftPpmPerDay: 5000 })).toThrow(RangeError);
  });
});

describe("outdoorCalibrationOffsetPpm", () => {
  it("calcula o offset de calibração em ar externo", () => {
    expect(outdoorCalibrationOffsetPpm(520, 420)).toBe(-100);
    expect(outdoorCalibrationOffsetPpm(420, 420)).toBe(0);
  });

  it("rejeita referência absurda", () => {
    expect(() => outdoorCalibrationOffsetPpm(100, 420)).toThrow(RangeError);
    expect(() => outdoorCalibrationOffsetPpm(420, Number.NaN)).toThrow(RangeError);
  });
});
