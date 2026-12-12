#include "alert.h"

#include <cmath>

AlertEngine::AlertEngine(AlertConfig config) : config_(config) {
  // Configuração inválida cai para o padrão seguro (nunca alerta desligado
  // por parâmetro absurdo).
  if (!std::isfinite(config_.sustainMinutes) || config_.sustainMinutes < 0.0f ||
      config_.sustainMinutes > 24.0f * 60.0f) {
    config_.sustainMinutes = 15.0f;
  }
  if (!std::isfinite(config_.clearMinutes) || config_.clearMinutes < 0.0f ||
      config_.clearMinutes > 24.0f * 60.0f) {
    config_.clearMinutes = 10.0f;
  }
  if (!std::isfinite(config_.hysteresisFraction) ||
      config_.hysteresisFraction < 0.0f || config_.hysteresisFraction > 0.5f) {
    config_.hysteresisFraction = 0.1f;
  }
  if (!std::isfinite(config_.expectedIntervalMinutes) ||
      config_.expectedIntervalMinutes <= 0.0f ||
      config_.expectedIntervalMinutes > 24.0f * 60.0f) {
    config_.expectedIntervalMinutes = 5.0f;
  }
}

bool AlertEngine::isActive(AlertKind kind) const {
  return channels_[static_cast<int>(kind)].active;
}

int AlertEngine::activeCount() const {
  int count = 0;
  for (const Channel& channel : channels_) {
    if (channel.active) count += 1;
  }
  return count;
}

int AlertEngine::ingest(const AirReading& reading, float atMinute,
                        AlertTransition* out, int outCapacity) {
  if (!std::isfinite(atMinute)) return 0;
  // Relógio não-monotônico: ignora sem mover lastMinute_.
  if (lastMinute_ >= 0.0f && atMinute < lastMinute_) return 0;
  const float rawDt = lastMinute_ < 0.0f ? 0.0f : atMinute - lastMinute_;
  const float cap = 2.0f * config_.expectedIntervalMinutes;
  const bool gap = rawDt > cap;
  if (gap) {
    for (Channel& channel : channels_) {
      channel.deviatingMinutes = 0.0f;
      channel.clearingMinutes = 0.0f;
    }
  }
  const float dt = gap ? 0.0f : (rawDt < cap ? rawDt : cap);
  lastMinute_ = atMinute;

  const bool plausible = isPlausibleReading(reading);
  const float h = config_.hysteresisFraction;

  struct Signal {
    bool deviating;
    bool cleared;
  };
  const Signal signals[static_cast<int>(AlertKind::Count)] = {
      // Co2Alto
      plausible
          ? Signal{reading.co2Ppm - reading.co2OutdoorPpm > kCo2DeltaMaxPpm,
                   reading.co2Ppm - reading.co2OutdoorPpm <=
                       kCo2DeltaMaxPpm * (1.0f - h)}
          : Signal{false, false},
      // Pm25Alto
      plausible ? Signal{reading.pm25UgM3 > kPm25MaxUgM3,
                         reading.pm25UgM3 <= kPm25MaxUgM3 * (1.0f - h)}
                : Signal{false, false},
      // Pm10Alto
      plausible ? Signal{reading.pm10UgM3 > kPm10MaxUgM3,
                         reading.pm10UgM3 <= kPm10MaxUgM3 * (1.0f - h)}
                : Signal{false, false},
      // UmidadeAlta
      plausible ? Signal{reading.relativeHumidityPct > kHumidityMaxPct,
                         reading.relativeHumidityPct <=
                             kHumidityMaxPct * (1.0f - h / 2.0f)}
                : Signal{false, false},
      // UmidadeBaixa
      plausible ? Signal{reading.relativeHumidityPct < kHumidityMinPct,
                         reading.relativeHumidityPct >=
                             kHumidityMinPct * (1.0f + h / 2.0f)}
                : Signal{false, false},
      // TemperaturaFora
      plausible
          ? Signal{reading.temperatureC < kTemperatureMinC ||
                       reading.temperatureC > kTemperatureMaxC,
                   reading.temperatureC >= kTemperatureMinC + 0.3f &&
                       reading.temperatureC <= kTemperatureMaxC - 0.3f}
          : Signal{false, false},
      // FalhaSensor
      Signal{!plausible, plausible},
  };

  int transitions = 0;
  for (int i = 0; i < static_cast<int>(AlertKind::Count); i += 1) {
    Channel& channel = channels_[i];
    const Signal& signal = signals[i];
    const float sustain =
        (i == static_cast<int>(AlertKind::FalhaSensor)) ? 0.0f : config_.sustainMinutes;

    if (!channel.active) {
      if (signal.deviating) {
        channel.deviatingMinutes += dt;
        if (channel.deviatingMinutes >= sustain) {
          channel.active = true;
          channel.clearingMinutes = 0.0f;
          if (out != nullptr && transitions < outCapacity) {
            out[transitions] = AlertTransition{static_cast<AlertKind>(i), true};
          }
          transitions += 1;
        }
      } else {
        channel.deviatingMinutes = 0.0f;
      }
    } else if (signal.cleared) {
      channel.clearingMinutes += dt;
      if (channel.clearingMinutes >= config_.clearMinutes) {
        channel.active = false;
        channel.deviatingMinutes = 0.0f;
        if (out != nullptr && transitions < outCapacity) {
          out[transitions] = AlertTransition{static_cast<AlertKind>(i), false};
        }
        transitions += 1;
      }
    } else {
      channel.clearingMinutes = 0.0f;
    }
  }
  return transitions;
}
