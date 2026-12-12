import { describe, expect, it } from "vitest";
import {
  buildPmocReport,
  complianceSummary,
  maintenanceStatus,
  pmocReportMarkdown,
  type TimedReading,
} from "./pmoc.js";
import type { AirReading } from "./standards.js";

const good: AirReading = {
  temperatureC: 23.5,
  relativeHumidityPct: 50,
  co2Ppm: 800,
  co2OutdoorPpm: 420,
  pm25UgM3: 10,
  pm10UgM3: 18,
};

function series(count: number, reading: AirReading): TimedReading[] {
  return Array.from({ length: count }, (_, i) => ({ atMinute: i * 5, reading }));
}

describe("maintenanceStatus", () => {
  it("classifica em dia, vence em breve, vencida e nunca executada", () => {
    const status = maintenanceStatus(
      [
        { activityId: "filtros", lastDoneIso: "2026-11-20" }, // 30 dias → vence 20/12
        { activityId: "bandeja-dreno", lastDoneIso: "2026-11-05" }, // venceu 05/12
        { activityId: "serpentina", lastDoneIso: "2026-12-01" }, // 90 dias → em dia
      ],
      "2026-12-12",
    );
    const byId = new Map(status.map((s) => [s.activity.id, s]));
    expect(byId.get("filtros")?.status).toBe("em-dia");
    expect(byId.get("filtros")?.nextDueIso).toBe("2026-12-20");
    expect(byId.get("bandeja-dreno")?.status).toBe("vencida");
    expect(byId.get("bandeja-dreno")?.daysRemaining).toBeLessThan(0);
    expect(byId.get("analise-laboratorial")?.status).toBe("nunca-executada");
  });

  it("data inválida é rejeitada", () => {
    expect(() => maintenanceStatus([], "12/12/2026")).toThrow(RangeError);
  });
});

describe("complianceSummary", () => {
  it("conta conformidade por parâmetro e falha de sensor sem esconder", () => {
    const readings = [
      ...series(80, good),
      ...series(20, { ...good, co2Ppm: 1600 }).map((r, i) => ({
        atMinute: 400 + i * 5,
        reading: r.reading,
      })),
      { atMinute: 999, reading: { ...good, co2Ppm: Number.NaN } },
    ];
    const summary = complianceSummary(readings);
    expect(summary.totalReadings).toBe(101);
    expect(summary.validReadings).toBe(100);
    expect(summary.pctSensorFailure).toBeCloseTo(0.99, 1);
    const co2 = summary.perParameter.find((p) => p.id === "co2");
    expect(co2?.pctOutOfReference).toBeCloseTo(20, 0);
    expect(summary.pm25Mean24h).toBeNull(); // cobertura < 75% de 24 h
    expect(summary.pmMean24hCoveragePct).toBeLessThan(75);
  });

  it("série vazia não inventa conformidade", () => {
    const summary = complianceSummary([]);
    expect(summary.pctSensorFailure).toBe(100);
    expect(summary.pm25Mean24h).toBeNull();
  });
});

describe("buildPmocReport + markdown", () => {
  const report = buildPmocReport({
    establishment: "Escola Horizonte",
    address: "Rua das Flores, 100 — Belo Horizonte/MG",
    responsibleTechnician: "Eng. Exemplo da Silva — CREA-MG 000000",
    equipment: [
      { tag: "SPLIT-01", type: "Split hi-wall", room: "Sala 204", capacityBtuPerHour: 24000 },
      { tag: "SPLIT-02", type: "Split hi-wall", room: "Sala 205", capacityBtuPerHour: 24000 },
      { tag: "CASSETE-01", type: "Cassete", room: "Auditório", capacityBtuPerHour: 36000 },
    ],
    readings: series(288, { ...good, co2Ppm: 1500 }),
    maintenance: [{ activityId: "filtros", lastDoneIso: "2026-10-01" }],
    reportDateIso: "2026-12-12",
    periodLabel: "05–11/12/2026",
  });

  it("soma capacidade e exige responsável técnico acima de 5 TR", () => {
    expect(report.totalCapacityBtuPerHour).toBe(84000);
    expect(report.totalCapacityTr).toBeCloseTo(7, 5);
    expect(report.requiresResponsibleTechnician).toBe(true);
  });

  it("recomendações derivam dos desvios e das vencidas", () => {
    const text = report.recommendations.join("\n");
    expect(text).toContain("Renovação de ar insuficiente");
    expect(text).toContain("vencida");
    expect(text).toContain("sem registro de execução");
  });

  it("markdown traz base legal, inventário, conformidade e limites", () => {
    const markdown = pmocReportMarkdown(report);
    expect(markdown).toContain("Lei 13.589/2018");
    expect(markdown).toContain("NBR 17037:2023");
    expect(markdown).toContain("SPLIT-01");
    expect(markdown).toContain("não substitui o responsável técnico");
    expect(markdown).toContain("84.000 BTU/h");
  });

  it("equipamento inválido é rejeitado", () => {
    expect(() =>
      buildPmocReport({
        establishment: "X",
        address: "Y",
        responsibleTechnician: "Z",
        equipment: [{ tag: "A", type: "Split", room: "Sala", capacityBtuPerHour: -1 }],
        readings: [],
        maintenance: [],
        reportDateIso: "2026-12-12",
        periodLabel: "—",
      }),
    ).toThrow(RangeError);
  });
});
