/**
 * Motor de alertas com histerese e tempo de sustentação.
 *
 * Alerta de qualidade do ar que pisca a cada leitura não serve: o CO2
 * cruza o limite, volta, cruza de novo — e ninguém mais olha. Este motor
 * exige que o desvio se SUSTENTE por N minutos para abrir o alerta e que
 * a leitura volte para dentro de uma faixa de histerese (limite − margem)
 * por M minutos para fechar. Falha de sensor abre alerta imediato
 * (fail-closed, baseline A10): sem medição, não há conformidade.
 *
 * O mesmo algoritmo roda no firmware (firmware/src/alert.cpp) — o painel
 * e o ESP32 concordam sobre quando alertar.
 */

import { isPlausibleReading, NBR_17037, type AirReading } from "./standards.js";

export type AlertKind =
  | "co2-alto"
  | "pm25-alto"
  | "pm10-alto"
  | "umidade-alta"
  | "umidade-baixa"
  | "temperatura-fora"
  | "falha-sensor";

export interface AlertEvent {
  kind: AlertKind;
  /** "abriu" ou "fechou". */
  transition: "abriu" | "fechou";
  /** Minuto simulado (ou epoch em minutos) da transição. */
  atMinute: number;
  /** Mensagem pronta para o canal (WhatsApp/webhook/buzzer), sem dado pessoal. */
  message: string;
}

export interface AlertConfig {
  /** Minutos de desvio contínuo para abrir alerta de parâmetro. */
  sustainMinutes: number;
  /** Minutos dentro da faixa de histerese para fechar. */
  clearMinutes: number;
  /** Margem de histerese como fração do limite (0–0,5). */
  hysteresisFraction: number;
  /**
   * Intervalo nominal de amostragem, minutos (padrão 5). Tempo sem
   * observação NÃO é creditado: gap maior que 2× este intervalo zera a
   * sustentação/limpeza em curso — alerta exige desvio OBSERVADO.
   */
  expectedIntervalMinutes?: number;
}

export const DEFAULT_ALERT_CONFIG: AlertConfig = {
  sustainMinutes: 15,
  clearMinutes: 10,
  hysteresisFraction: 0.1,
  expectedIntervalMinutes: 5,
};

interface ChannelState {
  active: boolean;
  /** Minutos contínuos em desvio (quando inativo). */
  deviatingMinutes: number;
  /** Minutos contínuos dentro da histerese (quando ativo). */
  clearingMinutes: number;
}

const KINDS: AlertKind[] = [
  "co2-alto",
  "pm25-alto",
  "pm10-alto",
  "umidade-alta",
  "umidade-baixa",
  "temperatura-fora",
  "falha-sensor",
];

export class AlertEngine {
  private readonly config: Required<AlertConfig>;
  private readonly channels = new Map<AlertKind, ChannelState>();
  private lastMinute: number | null = null;

  constructor(config: AlertConfig = DEFAULT_ALERT_CONFIG) {
    if (
      !Number.isFinite(config.sustainMinutes) ||
      config.sustainMinutes < 0 ||
      config.sustainMinutes > 24 * 60 ||
      !Number.isFinite(config.clearMinutes) ||
      config.clearMinutes < 0 ||
      config.clearMinutes > 24 * 60 ||
      !Number.isFinite(config.hysteresisFraction) ||
      config.hysteresisFraction < 0 ||
      config.hysteresisFraction > 0.5 ||
      (config.expectedIntervalMinutes !== undefined &&
        (!Number.isFinite(config.expectedIntervalMinutes) ||
          config.expectedIntervalMinutes <= 0 ||
          config.expectedIntervalMinutes > 24 * 60))
    ) {
      throw new RangeError("configuração de alerta fora da faixa válida");
    }
    this.config = { expectedIntervalMinutes: 5, ...config };
    for (const kind of KINDS) {
      this.channels.set(kind, { active: false, deviatingMinutes: 0, clearingMinutes: 0 });
    }
  }

  /** Alertas ativos agora. */
  activeAlerts(): AlertKind[] {
    return KINDS.filter((kind) => this.channels.get(kind)?.active);
  }

  /**
   * Alimenta uma leitura no instante `atMinute` (minutos, monotônico).
   * Retorna os eventos de transição gerados por esta leitura.
   */
  ingest(reading: AirReading, atMinute: number, roomName = "ambiente"): AlertEvent[] {
    if (!Number.isFinite(atMinute)) throw new RangeError("atMinute inválido");
    // Relógio não-monotônico: leitura ignorada, sem mover lastMinute
    // (senão o intervalo seguinte seria contado duas vezes).
    if (this.lastMinute !== null && atMinute < this.lastMinute) return [];
    const bruto = this.lastMinute === null ? 0 : atMinute - this.lastMinute;
    const teto = 2 * this.config.expectedIntervalMinutes;
    const gap = bruto > teto;
    if (gap) {
      // Gap sem dados: nada foi observado — sustentação e limpeza zeram.
      for (const channel of this.channels.values()) {
        channel.deviatingMinutes = 0;
        channel.clearingMinutes = 0;
      }
    }
    const dt = gap ? 0 : Math.min(bruto, teto);
    this.lastMinute = atMinute;

    const events: AlertEvent[] = [];
    const plausible = isPlausibleReading(reading);
    const h = this.config.hysteresisFraction;

    // Para cada canal: `deviating` = fora do limite; `cleared` = de volta
    // dentro da faixa com histerese. Entre os dois, o estado não muda.
    const signals: Record<AlertKind, { deviating: boolean; cleared: boolean }> = {
      "falha-sensor": { deviating: !plausible, cleared: plausible },
      "co2-alto": plausible
        ? {
            deviating: reading.co2Ppm - reading.co2OutdoorPpm > NBR_17037.co2DeltaMaxPpm,
            cleared:
              reading.co2Ppm - reading.co2OutdoorPpm <= NBR_17037.co2DeltaMaxPpm * (1 - h),
          }
        : { deviating: false, cleared: false },
      "pm25-alto": plausible
        ? {
            deviating: reading.pm25UgM3 > NBR_17037.pm25MaxUgM3,
            cleared: reading.pm25UgM3 <= NBR_17037.pm25MaxUgM3 * (1 - h),
          }
        : { deviating: false, cleared: false },
      "pm10-alto": plausible
        ? {
            deviating: reading.pm10UgM3 > NBR_17037.pm10MaxUgM3,
            cleared: reading.pm10UgM3 <= NBR_17037.pm10MaxUgM3 * (1 - h),
          }
        : { deviating: false, cleared: false },
      "umidade-alta": plausible
        ? {
            deviating: reading.relativeHumidityPct > NBR_17037.humidityMaxPct,
            cleared: reading.relativeHumidityPct <= NBR_17037.humidityMaxPct * (1 - h / 2),
          }
        : { deviating: false, cleared: false },
      "umidade-baixa": plausible
        ? {
            deviating: reading.relativeHumidityPct < NBR_17037.humidityMinPct,
            cleared: reading.relativeHumidityPct >= NBR_17037.humidityMinPct * (1 + h / 2),
          }
        : { deviating: false, cleared: false },
      "temperatura-fora": plausible
        ? {
            deviating:
              reading.temperatureC < NBR_17037.temperatureMinC ||
              reading.temperatureC > NBR_17037.temperatureMaxC,
            cleared:
              reading.temperatureC >= NBR_17037.temperatureMinC + 0.3 &&
              reading.temperatureC <= NBR_17037.temperatureMaxC - 0.3,
          }
        : { deviating: false, cleared: false },
    };

    for (const kind of KINDS) {
      const channel = this.channels.get(kind);
      if (!channel) continue;
      const signal = signals[kind];
      // Falha de sensor abre na hora (sustentação zero); os demais exigem
      // desvio sustentado.
      const sustain = kind === "falha-sensor" ? 0 : this.config.sustainMinutes;

      if (!channel.active) {
        if (signal.deviating) {
          channel.deviatingMinutes += dt;
          if (channel.deviatingMinutes >= sustain) {
            channel.active = true;
            channel.clearingMinutes = 0;
            events.push({
              kind,
              transition: "abriu",
              atMinute,
              message: alertMessage(kind, "abriu", reading, roomName),
            });
          }
        } else {
          channel.deviatingMinutes = 0;
        }
      } else if (signal.cleared) {
        channel.clearingMinutes += dt;
        if (channel.clearingMinutes >= this.config.clearMinutes) {
          channel.active = false;
          channel.deviatingMinutes = 0;
          events.push({
            kind,
            transition: "fechou",
            atMinute,
            message: alertMessage(kind, "fechou", reading, roomName),
          });
        }
      } else {
        channel.clearingMinutes = 0;
      }
    }

    return events;
  }
}

export function alertMessage(
  kind: AlertKind,
  transition: "abriu" | "fechou",
  reading: AirReading,
  roomName: string,
): string {
  const fmt = (v: number, d = 0): string =>
    v.toLocaleString("pt-BR", { minimumFractionDigits: d, maximumFractionDigits: d });
  if (transition === "fechou") {
    return `Ar Puro — ${roomName}: alerta encerrado (${kindLabel(kind)} voltou à faixa da NBR 17037).`;
  }
  switch (kind) {
    case "co2-alto":
      return `Ar Puro — ${roomName}: CO₂ em ${fmt(reading.co2Ppm)} ppm, acima do limite da NBR 17037 (externo + 700 ppm). Renovação de ar insuficiente para a ocupação.`;
    case "pm25-alto":
      return `Ar Puro — ${roomName}: PM2,5 em ${fmt(reading.pm25UgM3)} µg/m³, acima da referência de 25 µg/m³. Verifique filtros e fontes internas.`;
    case "pm10-alto":
      return `Ar Puro — ${roomName}: PM10 em ${fmt(reading.pm10UgM3)} µg/m³, acima da referência de 50 µg/m³. Verifique filtros e limpeza.`;
    case "umidade-alta":
      return `Ar Puro — ${roomName}: umidade em ${fmt(reading.relativeHumidityPct)}%, acima de 65%. Risco de fungos — verifique bandeja, dreno e renovação.`;
    case "umidade-baixa":
      return `Ar Puro — ${roomName}: umidade em ${fmt(reading.relativeHumidityPct)}%, abaixo de 35%. Ar seco para os ocupantes.`;
    case "temperatura-fora":
      return `Ar Puro — ${roomName}: temperatura em ${fmt(reading.temperatureC, 1)} °C, fora da faixa de 21–26 °C da NBR 17037.`;
    case "falha-sensor":
      return `Ar Puro — ${roomName}: falha de leitura do sensor. Sem medição não há conformidade — verifique o equipamento e registre no PMOC.`;
  }
}

export function kindLabel(kind: AlertKind): string {
  switch (kind) {
    case "co2-alto":
      return "CO₂ alto";
    case "pm25-alto":
      return "PM2,5 alto";
    case "pm10-alto":
      return "PM10 alto";
    case "umidade-alta":
      return "umidade alta";
    case "umidade-baixa":
      return "umidade baixa";
    case "temperatura-fora":
      return "temperatura fora da faixa";
    case "falha-sensor":
      return "falha de sensor";
  }
}
