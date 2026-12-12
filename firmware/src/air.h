// ar-puro — classificação do ar interior (ABNT NBR 17037:2023).
// Módulo puro (sem Arduino): o mesmo algoritmo do simulador
// (simulator/src/standards.ts), testado no alvo native com Unity.
#pragma once

struct AirReading {
  float temperatureC;
  float relativeHumidityPct;
  float co2Ppm;
  float co2OutdoorPpm;
  float pm25UgM3;
  float pm10UgM3;
};

enum class ParameterStatus { Conforme, Atencao, Fora, Falha };
enum class OverallStatus { Conforme, Atencao, NaoConforme, Falha };

// Limites da NBR 17037:2023 (valores divulgados pela ABRAVA).
constexpr float kTemperatureMinC = 21.0f;
constexpr float kTemperatureMaxC = 26.0f;
constexpr float kHumidityMinPct = 35.0f;
constexpr float kHumidityMaxPct = 65.0f;
constexpr float kCo2DeltaMaxPpm = 700.0f;
constexpr float kPm25MaxUgM3 = 25.0f;
constexpr float kPm10MaxUgM3 = 50.0f;

// Leitura plausível dos sensores (SCD41 + PMS5003). Fora disso é falha —
// e falha nunca vira conformidade (fail-closed).
bool isPlausibleReading(const AirReading& reading);

ParameterStatus classifyTemperature(float temperatureC);
ParameterStatus classifyHumidity(float relativeHumidityPct);
ParameterStatus classifyCo2(float co2Ppm, float co2OutdoorPpm);
ParameterStatus classifyPm25(float pm25UgM3);
ParameterStatus classifyPm10(float pm10UgM3);

OverallStatus overallStatus(const AirReading& reading);
