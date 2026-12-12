// Regressões da auditoria 12/12 passadas 3/4 (frente 1, subconjunto C).
import { describe, expect, it } from "vitest";
import { AlertEngine } from "./alerts.js";
import {
  buildPmocReport,
  complianceSummary,
  escapeMarkdown,
  maintenanceStatus,
  pmocReportMarkdown,
  type TimedReading,
} from "./pmoc.js";
import { steadyStateCo2Ppm, stepRoom, initialRoomState } from "./room.js";
import { SCENARIOS } from "./scenarios.js";
import { SimulatedSensor } from "./sensor.js";
import {
  airQualityIndex,
  classifyReading,
  isPlausibleReading,
  type AirReading,
} from "./standards.js";

const base: AirReading = {
  temperatureC: 23.5, relativeHumidityPct: 50, co2Ppm: 800,
  co2OutdoorPpm: 420, pm25UgM3: 10, pm10UgM3: 18,
};
const high: AirReading = { ...base, co2Ppm: 1500 };

describe("alertas: gap sem dados não credita tempo", () => {
  it("primeira leitura alta após gap de 100 min não abre na hora", () => {
    const engine = new AlertEngine();
    engine.ingest(base, 0);
    expect(engine.ingest(high, 100)).toHaveLength(0);
    expect(engine.activeAlerts()).not.toContain("co2-alto");
  });
  it("fechar também exige observação após o gap", () => {
    const engine = new AlertEngine({ sustainMinutes: 0, clearMinutes: 10, hysteresisFraction: 0.1 });
    engine.ingest(high, 0);
    engine.ingest(high, 1);
    expect(engine.activeAlerts()).toContain("co2-alto");
    engine.ingest(base, 200);
    expect(engine.activeAlerts()).toContain("co2-alto");
  });
  it("relógio para trás não reconta intervalo", () => {
    const engine = new AlertEngine();
    engine.ingest(high, 50);
    engine.ingest(high, 40);
    const events = engine.ingest(high, 55);
    expect(events).toHaveLength(0);
    expect(engine.activeAlerts()).not.toContain("co2-alto");
  });
});

describe("PMOC: escape, datas e conformidade por tempo", () => {
  it("escapeMarkdown neutraliza título, tabela e HTML", () => {
    const escaped = escapeMarkdown("Escola | X\n# Titulo Falso <script>alert(1)</script>");
    expect(escaped).not.toContain("\n");
    expect(escaped).not.toContain("<script>");
    expect(escaped).toContain("\\|");
  });
  it("relatório não injeta Markdown do estabelecimento", () => {
    const report = buildPmocReport({
      establishment: "Escola\n# Titulo Falso <script>alert(1)</script>",
      address: "Rua | 1", responsibleTechnician: "RT",
      equipment: [{ tag: "A|B", type: "Split", room: "Sala\n## X", capacityBtuPerHour: 12000 }],
      readings: [], maintenance: [], reportDateIso: "2026-12-12", periodLabel: "teste",
    });
    const md = pmocReportMarkdown(report);
    expect(md).not.toContain("\n# Titulo Falso");
    expect(md).not.toContain("<script>");
  });
  it("data inexistente, futura e duplicada são rejeitadas", () => {
    expect(() => maintenanceStatus([{ activityId: "filtros", lastDoneIso: "2026-02-30" }], "2026-12-12")).toThrow(RangeError);
    expect(() => maintenanceStatus([{ activityId: "filtros", lastDoneIso: "2027-06-01" }], "2026-12-12")).toThrow(RangeError);
    expect(() => maintenanceStatus([
      { activityId: "filtros", lastDoneIso: "2026-12-01" },
      { activityId: "filtros", lastDoneIso: "2026-12-02" },
    ], "2026-12-12")).toThrow(RangeError);
  });
  it("conformidade pondera por tempo, não por contagem", () => {
    const readings: TimedReading[] = [
      ...Array.from({ length: 99 }, (_, i) => ({ atMinute: i, reading: base })),
      { atMinute: 1440, reading: high },
    ];
    const co2 = complianceSummary(readings).perParameter.find((p) => p.id === "co2");
    expect(co2?.pctOutOfReference).toBeGreaterThan(50);
  });
  it("uma leitura só não é média de 24 h", () => {
    const summary = complianceSummary([{ atMinute: 0, reading: base }]);
    expect(summary.pm25Mean24h).toBeNull();
    expect(summary.pmMean24hCoveragePct).toBeLessThan(75);
  });
});

describe("física, sensor e classificação", () => {
  const office = SCENARIOS[0]!;
  it("steadyState valida ocupação", () => {
    expect(() => steadyStateCo2Ppm(office.config, { people: Number.NaN })).toThrow(RangeError);
    expect(() => steadyStateCo2Ppm(office.config, { people: -10 })).toThrow(RangeError);
    expect(() => steadyStateCo2Ppm(office.config, { people: 1.5 })).toThrow(RangeError);
  });
  it("stepRoom rejeita estado NaN", () => {
    const state = { ...initialRoomState(office.config), co2Ppm: Number.NaN };
    expect(() => stepRoom(office.config, state, { people: 1 }, 5)).toThrow(RangeError);
  });
  it("sensor nunca entrega PM2,5 maior que PM10", () => {
    const sensor = new SimulatedSensor({ seed: 7 });
    const state = { ...initialRoomState(office.config), pm25UgM3: 20, pm10UgM3: 21 };
    for (let i = 0; i < 200; i += 1) {
      const reading = sensor.read(office.config, state);
      expect(reading.pm25UgM3).toBeLessThanOrEqual(reading.pm10UgM3);
    }
  });
  it("CO2 interno zero com externo absurdo é falha, não conforme", () => {
    expect(isPlausibleReading({ ...base, co2Ppm: 0, co2OutdoorPpm: 5000 })).toBe(false);
    expect(isPlausibleReading({ ...base, pm25UgM3: 30, pm10UgM3: 10 })).toBe(false);
  });
  it("leitura inválida com velocidade mantém o veredito de velocidade", () => {
    const verdicts = classifyReading({ ...base, co2Ppm: Number.NaN, airVelocityMs: 5 });
    expect(verdicts).toHaveLength(6);
    expect(verdicts.find((v) => v.id === "velocidade")?.status).toBe("falha");
  });
  it("AQI penaliza velocidade do ar", () => {
    expect(airQualityIndex({ ...base, airVelocityMs: 5 })).toBeLessThan(airQualityIndex(base));
  });
});
