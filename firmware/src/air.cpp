#include "air.h"

#include <cmath>

namespace {
bool inRange(float value, float min, float max) {
  return std::isfinite(value) && value >= min && value <= max;
}

ParameterStatus classifyRange(float value, float min, float max, float attentionMargin) {
  if (value < min || value > max) return ParameterStatus::Fora;
  if (value <= min + attentionMargin || value >= max - attentionMargin) {
    return ParameterStatus::Atencao;
  }
  return ParameterStatus::Conforme;
}

ParameterStatus classifyCap(float value, float max, float attentionFraction) {
  if (value > max) return ParameterStatus::Fora;
  if (value > max * attentionFraction) return ParameterStatus::Atencao;
  return ParameterStatus::Conforme;
}
}  // namespace

bool isPlausibleReading(const AirReading& reading) {
  return inRange(reading.temperatureC, -10.0f, 60.0f) &&
         inRange(reading.relativeHumidityPct, 0.0f, 100.0f) &&
         inRange(reading.co2Ppm, 0.0f, 5000.0f) &&
         inRange(reading.co2OutdoorPpm, 0.0f, 5000.0f) &&
         inRange(reading.pm25UgM3, 0.0f, 1000.0f) &&
         inRange(reading.pm10UgM3, 0.0f, 1000.0f);
}

ParameterStatus classifyTemperature(float temperatureC) {
  return classifyRange(temperatureC, kTemperatureMinC, kTemperatureMaxC, 0.5f);
}

ParameterStatus classifyHumidity(float relativeHumidityPct) {
  return classifyRange(relativeHumidityPct, kHumidityMinPct, kHumidityMaxPct, 3.0f);
}

ParameterStatus classifyCo2(float co2Ppm, float co2OutdoorPpm) {
  return classifyCap(co2Ppm - co2OutdoorPpm, kCo2DeltaMaxPpm, 0.85f);
}

ParameterStatus classifyPm25(float pm25UgM3) {
  return classifyCap(pm25UgM3, kPm25MaxUgM3, 0.8f);
}

ParameterStatus classifyPm10(float pm10UgM3) {
  return classifyCap(pm10UgM3, kPm10MaxUgM3, 0.8f);
}

OverallStatus overallStatus(const AirReading& reading) {
  if (!isPlausibleReading(reading)) return OverallStatus::Falha;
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
