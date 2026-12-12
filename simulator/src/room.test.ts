import { describe, expect, it } from "vitest";
import {
  initialRoomState,
  requiredOutdoorAir,
  steadyStateCo2Ppm,
  stepRoom,
  type RoomConfig,
} from "./room.js";
import { scenarioById } from "./scenarios.js";

const office = scenarioById("escritorio");

describe("física do ambiente (balanço de massa)", () => {
  it("CO2 converge para o regime permanente analítico", () => {
    let state = initialRoomState(office.config);
    for (let i = 0; i < 24 * 12; i += 1) {
      state = stepRoom(office.config, state, office.occupancy, 5);
    }
    const steady = steadyStateCo2Ppm(office.config, office.occupancy);
    expect(Math.abs(state.co2Ppm - steady)).toBeLessThan(2);
  });

  it("escritório dimensionado fica dentro do limite da NBR 17037", () => {
    const steady = steadyStateCo2Ppm(office.config, office.occupancy);
    expect(steady - office.config.outdoorCo2Ppm).toBeLessThanOrEqual(700);
  });

  it("sala de aula sem renovação estoura o limite de CO2", () => {
    const classroom = scenarioById("sala-de-aula");
    let state = initialRoomState(classroom.config);
    for (let i = 0; i < 6 * 12; i += 1) {
      state = stepRoom(classroom.config, state, classroom.occupancy, 5);
    }
    expect(state.co2Ppm - classroom.config.outdoorCo2Ppm).toBeGreaterThan(700);
  });

  it("sem renovação não há regime: Infinity, não número falso", () => {
    const sealed: RoomConfig = { ...office.config, airChangesPerHour: 0 };
    expect(steadyStateCo2Ppm(sealed, office.occupancy)).toBe(Number.POSITIVE_INFINITY);
    let state = initialRoomState(sealed);
    state = stepRoom(sealed, state, office.occupancy, 60);
    expect(state.co2Ppm).toBeGreaterThan(sealed.outdoorCo2Ppm);
  });

  it("filtro eficiente derruba partículas; filtro vencido, não", () => {
    const clinic = scenarioById("clinica");
    const run = (filterEfficiency: number): number => {
      const config = { ...clinic.config, filterEfficiency };
      let state = initialRoomState(config);
      for (let i = 0; i < 24 * 12; i += 1) {
        state = stepRoom(config, state, clinic.occupancy, 5);
      }
      return state.pm25UgM3;
    };
    expect(run(0.9)).toBeLessThan(run(0.08));
    expect(run(0.08)).toBeGreaterThan(25);
  });

  it("ambiente vazio volta ao ar externo", () => {
    let state = { ...initialRoomState(office.config), co2Ppm: 1800, pm25UgM3: 60 };
    for (let i = 0; i < 24 * 12; i += 1) {
      state = stepRoom(office.config, state, { people: 0 }, 5);
    }
    expect(Math.abs(state.co2Ppm - office.config.outdoorCo2Ppm)).toBeLessThan(5);
  });

  it("entradas inválidas são rejeitadas na fronteira", () => {
    const state = initialRoomState(office.config);
    expect(() => stepRoom({ ...office.config, volumeM3: -1 }, state, office.occupancy, 5)).toThrow(RangeError);
    expect(() => stepRoom(office.config, state, { people: -3 }, 5)).toThrow(RangeError);
    expect(() => stepRoom(office.config, state, office.occupancy, Number.NaN)).toThrow(RangeError);
    expect(() => stepRoom({ ...office.config, filterEfficiency: 2 }, state, office.occupancy, 5)).toThrow(RangeError);
  });
});

describe("requiredOutdoorAir", () => {
  it("dimensiona a renovação para o limite de +700 ppm", () => {
    const result = requiredOutdoorAir({ people: 18, co2PerPersonLPerHour: 18 });
    // G = 18 × 18 L/h = 0,324 m³/h; Q = G / 700e-6 ≈ 463 m³/h ≈ 25,7 m³/h/pessoa.
    expect(result.totalM3PerHour).toBeGreaterThan(450);
    expect(result.totalM3PerHour).toBeLessThan(475);
    expect(result.perPersonM3PerHour).toBeGreaterThan(24);
    expect(result.perPersonLPerSecond).toBeGreaterThan(6.5);
    expect(result.perPersonLPerSecond).toBeLessThan(7.5);
  });

  it("zero pessoas pede zero vazão; entrada inválida é rejeitada", () => {
    expect(requiredOutdoorAir({ people: 0 }).totalM3PerHour).toBe(0);
    expect(() => requiredOutdoorAir({ people: -1 })).toThrow(RangeError);
  });
});
