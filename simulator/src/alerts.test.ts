import { describe, expect, it } from "vitest";
import { AlertEngine } from "./alerts.js";
import type { AirReading } from "./standards.js";

const base: AirReading = {
  temperatureC: 23.5,
  relativeHumidityPct: 50,
  co2Ppm: 800,
  co2OutdoorPpm: 420,
  pm25UgM3: 10,
  pm10UgM3: 18,
};
const co2High: AirReading = { ...base, co2Ppm: 1500 };

describe("AlertEngine — histerese e sustentação", () => {
  it("desvio curto não alerta; desvio sustentado alerta uma vez", () => {
    const engine = new AlertEngine({ sustainMinutes: 15, clearMinutes: 10, hysteresisFraction: 0.1 });
    const events = [];
    for (let minute = 0; minute <= 10; minute += 5) events.push(...engine.ingest(co2High, minute));
    expect(events).toHaveLength(0);
    for (let minute = 15; minute <= 60; minute += 5) events.push(...engine.ingest(co2High, minute));
    expect(events).toHaveLength(1);
    expect(events[0]?.kind).toBe("co2-alto");
    expect(events[0]?.transition).toBe("abriu");
    expect(engine.activeAlerts()).toContain("co2-alto");
  });

  it("fecha só depois de voltar à faixa com histerese pelo tempo exigido", () => {
    const engine = new AlertEngine({ sustainMinutes: 0, clearMinutes: 10, hysteresisFraction: 0.1 });
    engine.ingest(co2High, 0);
    engine.ingest(co2High, 1);
    expect(engine.activeAlerts()).toContain("co2-alto");
    // 1.080 ppm = +660 sobre o externo: dentro do limite (700), fora da
    // histerese (630) — o alerta NÃO fecha aqui (é o anti-pisca).
    const borderline: AirReading = { ...base, co2Ppm: 1080 };
    for (let minute = 2; minute <= 30; minute += 2) engine.ingest(borderline, minute);
    expect(engine.activeAlerts()).toContain("co2-alto");
    // 900 ppm = +480: dentro da histerese; fecha após 10 min.
    const events = [];
    for (let minute = 32; minute <= 60; minute += 2) events.push(...engine.ingest(base, minute));
    expect(events.some((e) => e.transition === "fechou")).toBe(true);
    expect(engine.activeAlerts()).not.toContain("co2-alto");
  });

  it("falha de sensor alerta na hora (fail-closed) e fecha ao voltar", () => {
    const engine = new AlertEngine();
    const broken: AirReading = { ...base, co2Ppm: Number.NaN };
    const opened = engine.ingest(broken, 0, "Sala 204");
    expect(opened).toHaveLength(1);
    expect(opened[0]?.kind).toBe("falha-sensor");
    expect(opened[0]?.message).toContain("Sala 204");
    const events = [];
    for (let minute = 1; minute <= 30; minute += 1) events.push(...engine.ingest(base, minute));
    expect(events.some((e) => e.kind === "falha-sensor" && e.transition === "fechou")).toBe(true);
  });

  it("configuração inválida é rejeitada", () => {
    expect(
      () => new AlertEngine({ sustainMinutes: -1, clearMinutes: 10, hysteresisFraction: 0.1 }),
    ).toThrow(RangeError);
    expect(
      () => new AlertEngine({ sustainMinutes: 15, clearMinutes: 10, hysteresisFraction: 0.9 }),
    ).toThrow(RangeError);
  });

  it("mensagem de alerta não carrega dado pessoal, só o ambiente", () => {
    const engine = new AlertEngine({ sustainMinutes: 0, clearMinutes: 0, hysteresisFraction: 0 });
    const events = engine.ingest({ ...base, pm25UgM3: 80 }, 0, "Recepção");
    engine.ingest({ ...base, pm25UgM3: 80 }, 1, "Recepção");
    const all = [...events];
    expect(all.every((e) => !/@|cpf|senha/i.test(e.message))).toBe(true);
  });
});
