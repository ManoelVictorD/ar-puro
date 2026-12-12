#include "air.h"

#include <cmath>

namespace {
bool inRange(float value, float min, float max) {
  return std::isfinite(value) && value >= min && value <= max;
}

ParameterStatus classifyRange(float value, float min, float max, float attentionMargin) {
  if (!std::isfinite(value)) return ParameterStatus::Falha;
  if (value < min || value > max) return ParameterStatus::Fora;
  if (value <= min + attentionMargin || value >= max - attentionMargin) {
    return ParameterStatus::Atencao;
  }
  return ParameterStatus::Conforme;
}

ParameterStatus classifyCap(float value, float max, float attentionFraction) {
  if (!std::isfinite(value)) return ParameterStatus::Falha;
  if (value > max) return ParameterStatus::Fora;
  if (value > max * attentionFraction) return ParameterStatus::Atencao;
  return ParameterStatus::Conforme;
}
}  // namespace

bool isPlausibleReading(const AirReading& reading) {
  return inRange(reading.temperatureC, -10.0f, 60.0f) &&
         inRange(reading.relativeHumidityPct, 0.0f, 100.0f) &&
         inRange(reading.co2Ppm, 300.0f, 5000.0f) &&
         inRange(reading.co2OutdoorPpm, 300.0f, 2000.0f) &&
         inRange(reading.pm25UgM3, 0.0f, 1000.0f) &&
         inRange(reading.pm10UgM3, 0.0f, 1000.0f) &&
         reading.pm25UgM3 <= reading.pm10UgM3;
}

ParameterStatus classifyTemperature(float temperatureC) {
  return classifyRange(temperatureC, kTemperatureMinC, kTemperatureMaxC, 0.5f);
}

ParameterStatus classifyHumidity(float relativeHumidityPct) {
  return classifyRange(relativeHumidityPct, kHumidityMinPct, kHumidityMaxPct, 3.0f);
}

ParameterStatus classifyCo2(float co2Ppm, float co2OutdoorPpm) {
  if (!std::isfinite(co2Ppm) || !std::isfinite(co2OutdoorPpm)) {
    return ParameterStatus::Falha;
  }
  return classifyCap(co2Ppm - co2OutdoorPpm, kCo2DeltaMaxPpm, 0.85f);
}

ParameterStatus classifyPm25(float pm25UgM3) {
  return classifyCap(pm25UgM3, kPm25MaxUgM3, 0.8f);
}

ParameterStatus classifyPm10(float pm10UgM3) {
  return classifyCap(pm10UgM3, kPm10MaxUgM3, 0.8f);
}

OverallStatus overallStatus(const AirReading& reading) {
  if (!isPlausibleReading(reading)) {
    // Saturação do sensor (CO2/PM acima da faixa) é não-conformidade,
    // não falha: o ar está pior que o teto de medição. O resto continua
    // precisando ser plausível para não mascarar sensor quebrado.
    const bool restPlausible =
        inRange(reading.temperatureC, -10.0f, 60.0f) &&
        inRange(reading.relativeHumidityPct, 0.0f, 100.0f) &&
        inRange(reading.co2OutdoorPpm, 300.0f, 2000.0f) &&
        std::isfinite(reading.co2Ppm) && reading.co2Ppm >= 300.0f &&
        std::isfinite(reading.pm25UgM3) && reading.pm25UgM3 >= 0.0f &&
        std::isfinite(reading.pm10UgM3) && reading.pm10UgM3 >= 0.0f;
    const bool saturated = reading.co2Ppm > 5000.0f ||
                           reading.pm25UgM3 > 1000.0f ||
                           reading.pm10UgM3 > 1000.0f;
    if (restPlausible && saturated) return OverallStatus::NaoConforme;
    return OverallStatus::Falha;
  }
  const ParameterStatus statuses[] = {
      classifyTemperature(reading.temperatureC),
      classifyHumidity(reading.relativeHumidityPct),
      classifyCo2(reading.co2Ppm, reading.co2OutdoorPpm),
      classifyPm25(reading.pm25UgM3),
      classifyPm10(reading.pm10UgM3),
  };
  bool attention = false;
  for (ParameterStatus status : statuses) {
    if (status == ParameterStatus::Fora) return OverallStatus::NaoConforme;
    if (status == ParameterStatus::Atencao) attention = true;
  }
  return attention ? OverallStatus::Atencao : OverallStatus::Conforme;
}
