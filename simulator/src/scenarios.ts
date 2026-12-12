/**
 * Cenários prontos do simulador — ambientes reais onde o PMOC é exigido
 * e onde a qualidade do ar costuma sair da norma sem ninguém perceber.
 * Cada cenário é uma configuração de ambiente + ocupação; o usuário pode
 * ajustar os controles a partir dele.
 */

import type { OccupancyInput, RoomConfig } from "./room.js";

export interface Scenario {
  id: string;
  label: string;
  description: string;
  config: RoomConfig;
  occupancy: OccupancyInput;
  /** Nome do ambiente usado nos alertas e no relatório. */
  roomName: string;
}

const base = {
  outdoorCo2Ppm: 420,
  outdoorPm25UgM3: 12,
  outdoorPm10UgM3: 20,
  recirculationPerHour: 4,
};

export const SCENARIOS: Scenario[] = [
  {
    id: "escritorio",
    label: "Escritório (renovação adequada)",
    description:
      "Escritório de 120 m² com 18 pessoas e renovação dimensionada: o CO2 estabiliza dentro da NBR 17037.",
    roomName: "Escritório — 3º andar",
    config: {
      ...base,
      volumeM3: 324,
      airChangesPerHour: 1.6,
      filterEfficiency: 0.65,
      setpointC: 23,
      operatingHumidityPct: 50,
    },
    occupancy: { people: 18, co2PerPersonLPerHour: 18, pm25SourceUgPerHour: 800, pm10SourceUgPerHour: 1500 },
  },
  {
    id: "sala-de-aula",
    label: "Sala de aula lotada (sem renovação)",
    description:
      "Sala de aula com 32 alunos e ar-condicionado split sem captação de ar externo: o CO2 dispara — é o caso clássico que o PMOC deveria flagrar.",
    roomName: "Sala de aula 204",
    config: {
      ...base,
      volumeM3: 210,
      airChangesPerHour: 0.7,
      filterEfficiency: 0.3,
      setpointC: 23,
      operatingHumidityPct: 55,
    },
    occupancy: { people: 32, co2PerPersonLPerHour: 14, pm25SourceUgPerHour: 600, pm10SourceUgPerHour: 4000 },
  },
  {
    id: "academia",
    label: "Academia (carga alta)",
    description:
      "Academia com 25 pessoas em exercício: a geração de CO2 por pessoa é várias vezes a do escritório e a umidade sobe junto.",
    roomName: "Academia — salão de musculação",
    config: {
      ...base,
      volumeM3: 600,
      airChangesPerHour: 2.2,
      filterEfficiency: 0.6,
      setpointC: 22,
      operatingHumidityPct: 55,
    },
    occupancy: { people: 25, co2PerPersonLPerHour: 65, pm25SourceUgPerHour: 1000, pm10SourceUgPerHour: 6000 },
  },
  {
    id: "clinica",
    label: "Clínica (filtro vencido)",
    description:
      "Recepção de clínica com filtro saturado: as partículas sobem mesmo com renovação razoável — manutenção vencida aparece no ar.",
    roomName: "Clínica — recepção",
    config: {
      ...base,
      volumeM3: 210,
      airChangesPerHour: 1.8,
      filterEfficiency: 0.08,
      setpointC: 23,
      operatingHumidityPct: 52,
    },
    occupancy: { people: 14, co2PerPersonLPerHour: 18, pm25SourceUgPerHour: 9000, pm10SourceUgPerHour: 14000 },
  },
  {
    id: "restaurante",
    label: "Restaurante (cozinha acoplada)",
    description:
      "Salão de restaurante com cozinha acoplada: PM2,5 de fritura vaza para o salão e estoura a referência.",
    roomName: "Restaurante — salão",
    config: {
      ...base,
      volumeM3: 450,
      airChangesPerHour: 2.5,
      filterEfficiency: 0.5,
      setpointC: 23,
      operatingHumidityPct: 55,
    },
    occupancy: { people: 40, co2PerPersonLPerHour: 20, pm25SourceUgPerHour: 40000, pm10SourceUgPerHour: 30000 },
  },
];

export function scenarioById(id: string): Scenario {
  const found = SCENARIOS.find((scenario) => scenario.id === id);
  if (!found) throw new RangeError(`cenário desconhecido: ${id}`);
  return found;
}
