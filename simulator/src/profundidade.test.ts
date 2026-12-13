/**
 * Profundidade (auditoria 13/12): cenários prontos, prioridade do veredito
 * geral, rótulos/referências de todos os parâmetros e mensagens de alerta
 * de todos os tipos — superfícies que a interface usa e não tinham teste.
 */
import { describe, expect, it } from "vitest";
import { alertMessage, kindLabel, type AlertKind } from "./alerts.js";
import { initialRoomState, steadyStateCo2Ppm, validateRoomConfig } from "./room.js";
import { SCENARIOS, scenarioById } from "./scenarios.js";
import { seededRandom } from "./sensor.js";
import {
  labelOf,
  overallStatus,
  referenceOf,
  type AirReading,
  type ParameterId,
  type ParameterStatus,
  type ParameterVerdict,
} from "./standards.js";

const reading: AirReading = {
  temperatureC: 28.4,
  relativeHumidityPct: 72,
  co2Ppm: 1500,
  co2OutdoorPpm: 420,
  pm25UgM3: 40,
  pm10UgM3: 80,
  airVelocityMs: 0.3,
};

describe("cenários prontos", () => {
  it("ids únicos, configuração válida e ocupação plausível em todos", () => {
    const ids = SCENARIOS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const scenario of SCENARIOS) {
      expect(() => validateRoomConfig(scenario.config)).not.toThrow();
      expect(scenario.occupancy.people).toBeGreaterThan(0);
      expect(scenario.label.length).toBeGreaterThan(0);
      expect(scenario.roomName.length).toBeGreaterThan(0);
      // regime permanente finito: todo cenário tem renovação > 0
      expect(Number.isFinite(steadyStateCo2Ppm(scenario.config, scenario.occupancy))).toBe(true);
      const state = initialRoomState(scenario.config);
      expect(state.elapsedMinutes).toBe(0);
      expect(state.co2Ppm).toBe(scenario.config.outdoorCo2Ppm);
    }
  });

  it("scenarioById encontra todos e rejeita desconhecido", () => {
    for (const scenario of SCENARIOS) {
      expect(scenarioById(scenario.id)).toBe(scenario);
    }
    expect(() => scenarioById("narnia")).toThrow(RangeError);
    expect(() => scenarioById("")).toThrow(RangeError);
  });

  it("narrativa dos cenários confere com a física (escritório ok, sala estoura)", () => {
    const office = scenarioById("escritorio");
    const classroom = scenarioById("sala-de-aula");
    const officeDelta = steadyStateCo2Ppm(office.config, office.occupancy) - office.config.outdoorCo2Ppm;
    const classDelta = steadyStateCo2Ppm(classroom.config, classroom.occupancy) - classroom.config.outdoorCo2Ppm;
    expect(officeDelta).toBeLessThanOrEqual(700);
    expect(classDelta).toBeGreaterThan(700);
  });
});

function verdict(status: ParameterStatus): ParameterVerdict {
  return {
    id: "co2",
    label: "CO₂",
    valueLabel: "—",
    referenceLabel: "—",
    status,
    explanation: "—",
  };
}

describe("veredito geral: o pior parâmetro manda", () => {
  it("vazio é falha (fail-closed), nunca conforme", () => {
    expect(overallStatus([])).toBe("falha");
  });

  it("prioridade falha > fora > atencao > conforme", () => {
    expect(overallStatus([verdict("conforme"), verdict("atencao")])).toBe("atencao");
    expect(overallStatus([verdict("atencao"), verdict("fora")])).toBe("nao-conforme");
    expect(overallStatus([verdict("fora"), verdict("falha")])).toBe("falha");
    expect(overallStatus([verdict("conforme"), verdict("conforme")])).toBe("conforme");
  });
});

describe("rótulos e referências de todos os parâmetros", () => {
  const ids: ParameterId[] = ["temperatura", "umidade", "co2", "pm25", "pm10", "velocidade"];

  it("todo parâmetro tem rótulo e referência não vazios e distintos", () => {
    const labels = ids.map(labelOf);
    const refs = ids.map(referenceOf);
    expect(labels.every((l) => l.length > 0)).toBe(true);
    expect(new Set(labels).size).toBe(ids.length);
    expect(refs.every((r) => r.length > 0)).toBe(true);
    expect(referenceOf("co2")).toContain("700 ppm");
    expect(referenceOf("pm25")).toContain("25");
    expect(referenceOf("velocidade")).toContain("0,20");
  });
});

describe("mensagens de alerta de todos os tipos", () => {
  const kinds: AlertKind[] = [
    "co2-alto", "pm25-alto", "pm10-alto", "umidade-alta",
    "umidade-baixa", "temperatura-fora", "falha-sensor",
  ];

  it("abertura cita ambiente e valor; fechamento cita o retorno à faixa", () => {
    for (const kind of kinds) {
      const opened = alertMessage(kind, "abriu", reading, "Sala 1");
      const closed = alertMessage(kind, "fechou", reading, "Sala 1");
      expect(opened).toContain("Sala 1");
      expect(closed).toContain("alerta encerrado");
      expect(closed).toContain(kindLabel(kind));
      expect(kindLabel(kind).length).toBeGreaterThan(0);
    }
    expect(alertMessage("co2-alto", "abriu", reading, "Sala 1")).toContain("1.500 ppm");
    expect(alertMessage("temperatura-fora", "abriu", reading, "Sala 1")).toContain("28,4 °C");
    expect(alertMessage("falha-sensor", "abriu", reading, "Sala 1")).toContain("Sem medição");
  });

  it("rótulos de alerta são distintos por tipo", () => {
    expect(new Set(kinds.map(kindLabel)).size).toBe(kinds.length);
  });
});

describe("PRNG com semente", () => {
  it("valores em [0,1), determinístico e sensível à semente", () => {
    const a = seededRandom(7);
    const b = seededRandom(7);
    const c = seededRandom(8);
    const seqA = Array.from({ length: 100 }, () => a());
    expect(seqA).toEqual(Array.from({ length: 100 }, () => b()));
    expect(seqA.every((v) => v >= 0 && v < 1)).toBe(true);
    expect(c()).not.toBe(seqA[0]);
    // sementes negativas/fracionárias não quebram (>>> 0 normaliza)
    expect(seededRandom(-1)()).toBeGreaterThanOrEqual(0);
    expect(seededRandom(1.5)()).toBeLessThan(1);
  });
});
