import { describe, expect, it } from "vitest";
import {
  airQualityIndex,
  classifyReading,
  isPlausibleReading,
  NBR_17037,
  overallStatus,
  type AirReading,
} from "./standards.js";

const good: AirReading = {
  temperatureC: 23.5,
  relativeHumidityPct: 50,
  co2Ppm: 800,
  co2OutdoorPpm: 420,
  pm25UgM3: 10,
  pm10UgM3: 18,
};

describe("NBR 17037 — valores de referência", () => {
  it("codifica os limites divulgados da norma", () => {
    expect(NBR_17037.temperatureMinC).toBe(21);
    expect(NBR_17037.temperatureMaxC).toBe(26);
    expect(NBR_17037.humidityMinPct).toBe(35);
    expect(NBR_17037.humidityMaxPct).toBe(65);
    expect(NBR_17037.co2DeltaMaxPpm).toBe(700);
    expect(NBR_17037.pm25MaxUgM3).toBe(25);
    expect(NBR_17037.pm10MaxUgM3).toBe(50);
    expect(NBR_17037.airVelocityMaxMs).toBe(0.2);
    expect(NBR_17037.fungiMaxUfcM3).toBe(750);
  });
});

describe("classifyReading", () => {
  it("leitura boa é conforme em tudo", () => {
    const verdicts = classifyReading(good);
    expect(verdicts.every((v) => v.status === "conforme")).toBe(true);
    expect(overallStatus(verdicts)).toBe("conforme");
  });

  it("CO2 é julgado pelo delta sobre o externo, não pelo valor absoluto", () => {
    // 1.100 ppm com externo a 420 = +680 → dentro; com externo a 400 = +700 → limite.
    const inside = classifyReading({ ...good, co2Ppm: 1100, co2OutdoorPpm: 420 });
    expect(inside.find((v) => v.id === "co2")?.status).not.toBe("fora");
    const outside = classifyReading({ ...good, co2Ppm: 1150, co2OutdoorPpm: 420 });
    expect(outside.find((v) => v.id === "co2")?.status).toBe("fora");
    expect(overallStatus(outside)).toBe("nao-conforme");
  });

  it("temperatura e umidade fora da faixa são 'fora'", () => {
    expect(
      classifyReading({ ...good, temperatureC: 27 }).find((v) => v.id === "temperatura")?.status,
    ).toBe("fora");
    expect(
      classifyReading({ ...good, temperatureC: 20 }).find((v) => v.id === "temperatura")?.status,
    ).toBe("fora");
    expect(
      classifyReading({ ...good, relativeHumidityPct: 70 }).find((v) => v.id === "umidade")?.status,
    ).toBe("fora");
    expect(
      classifyReading({ ...good, relativeHumidityPct: 30 }).find((v) => v.id === "umidade")?.status,
    ).toBe("fora");
  });

  it("partículas acima da referência são 'fora'; perto do limite é 'atencao'", () => {
    expect(classifyReading({ ...good, pm25UgM3: 26, pm10UgM3: 40 }).find((v) => v.id === "pm25")?.status).toBe("fora");
    expect(classifyReading({ ...good, pm25UgM3: 22, pm10UgM3: 40 }).find((v) => v.id === "pm25")?.status).toBe("atencao");
    expect(classifyReading({ ...good, pm10UgM3: 51 }).find((v) => v.id === "pm10")?.status).toBe("fora");
  });

  it("velocidade do ar só entra quando medida", () => {
    expect(classifyReading(good).some((v) => v.id === "velocidade")).toBe(false);
    const withVelocity = classifyReading({ ...good, airVelocityMs: 0.25 });
    expect(withVelocity.find((v) => v.id === "velocidade")?.status).toBe("fora");
  });

  it("leitura inválida vira falha em tudo — nunca conforme (fail-closed)", () => {
    const broken: AirReading = { ...good, co2Ppm: Number.NaN };
    const verdicts = classifyReading(broken);
    expect(verdicts.every((v) => v.status === "falha")).toBe(true);
    expect(overallStatus(verdicts)).toBe("falha");
    expect(isPlausibleReading(broken)).toBe(false);
    expect(isPlausibleReading({ ...good, temperatureC: 200 })).toBe(false);
    expect(isPlausibleReading({ ...good, relativeHumidityPct: -5 })).toBe(false);
    expect(isPlausibleReading(null as unknown as AirReading)).toBe(false);
  });
});

describe("airQualityIndex", () => {
  it("ar bom pontua alto; ar ruim pontua baixo; falha pontua zero", () => {
    expect(airQualityIndex(good)).toBeGreaterThan(80);
    const bad: AirReading = {
      temperatureC: 29,
      relativeHumidityPct: 78,
      co2Ppm: 2400,
      co2OutdoorPpm: 420,
      pm25UgM3: 90,
      pm10UgM3: 140,
    };
    expect(airQualityIndex(bad)).toBeLessThan(35);
    expect(airQualityIndex({ ...good, pm25UgM3: Number.NaN })).toBe(0);
  });

  it("é monotônico no CO2", () => {
    const scores = [600, 900, 1200, 1600, 2200].map((co2Ppm) =>
      airQualityIndex({ ...good, co2Ppm }),
    );
    for (let i = 1; i < scores.length; i += 1) {
      expect(scores[i]).toBeLessThanOrEqual(scores[i - 1] ?? 0);
    }
  });
});
