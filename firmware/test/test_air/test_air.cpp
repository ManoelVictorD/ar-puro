// Testes Unity da classificação NBR 17037 (firmware/src/air.h/.cpp).
// Espelham simulator/src/standards.test.ts — as mesmas fronteiras.
#include <unity.h>

#include <cmath>

#include "air.h"

void setUp() {}
void tearDown() {}

static AirReading good() {
  return AirReading{23.5f, 50.0f, 800.0f, 420.0f, 10.0f, 18.0f};
}

void test_good_reading_is_conforme() {
  TEST_ASSERT_TRUE(overallStatus(good()) == OverallStatus::Conforme);
}

void test_co2_uses_delta_over_outdoor() {
  AirReading inside = good();
  inside.co2Ppm = 1100.0f;  // +680 sobre o externo: dentro
  TEST_ASSERT_TRUE(classifyCo2(inside.co2Ppm, inside.co2OutdoorPpm) !=
                   ParameterStatus::Fora);
  AirReading outside = good();
  outside.co2Ppm = 1150.0f;  // +730: fora
  TEST_ASSERT_TRUE(classifyCo2(outside.co2Ppm, outside.co2OutdoorPpm) ==
                   ParameterStatus::Fora);
  TEST_ASSERT_TRUE(overallStatus(outside) == OverallStatus::NaoConforme);
}

void test_temperature_and_humidity_ranges() {
  TEST_ASSERT_TRUE(classifyTemperature(27.0f) == ParameterStatus::Fora);
  TEST_ASSERT_TRUE(classifyTemperature(20.0f) == ParameterStatus::Fora);
  TEST_ASSERT_TRUE(classifyTemperature(23.5f) == ParameterStatus::Conforme);
  TEST_ASSERT_TRUE(classifyHumidity(70.0f) == ParameterStatus::Fora);
  TEST_ASSERT_TRUE(classifyHumidity(30.0f) == ParameterStatus::Fora);
  TEST_ASSERT_TRUE(classifyHumidity(50.0f) == ParameterStatus::Conforme);
}

void test_particles_caps() {
  TEST_ASSERT_TRUE(classifyPm25(26.0f) == ParameterStatus::Fora);
  TEST_ASSERT_TRUE(classifyPm25(22.0f) == ParameterStatus::Atencao);
  TEST_ASSERT_TRUE(classifyPm25(10.0f) == ParameterStatus::Conforme);
  TEST_ASSERT_TRUE(classifyPm10(51.0f) == ParameterStatus::Fora);
}

void test_invalid_reading_is_falha_never_conforme() {
  AirReading broken = good();
  broken.co2Ppm = NAN;
  TEST_ASSERT_FALSE(isPlausibleReading(broken));
  TEST_ASSERT_TRUE(overallStatus(broken) == OverallStatus::Falha);
  AirReading absurd = good();
  absurd.temperatureC = 200.0f;
  TEST_ASSERT_TRUE(overallStatus(absurd) == OverallStatus::Falha);
}

void test_classify_nan_is_falha_and_saturation_is_fora() {
  TEST_ASSERT_TRUE(classifyCo2(NAN, 420.0f) == ParameterStatus::Falha);
  TEST_ASSERT_TRUE(classifyPm25(NAN) == ParameterStatus::Falha);
  TEST_ASSERT_TRUE(classifyPm10(NAN) == ParameterStatus::Falha);
  TEST_ASSERT_TRUE(classifyTemperature(NAN) == ParameterStatus::Falha);
  TEST_ASSERT_TRUE(classifyHumidity(NAN) == ParameterStatus::Falha);
  AirReading saturated = good();
  saturated.co2Ppm = 6000.0f;
  TEST_ASSERT_TRUE(overallStatus(saturated) == OverallStatus::NaoConforme);
  AirReading impossible = good();
  impossible.pm25UgM3 = 30.0f;
  impossible.pm10UgM3 = 10.0f;
  TEST_ASSERT_FALSE(isPlausibleReading(impossible));
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_good_reading_is_conforme);
  RUN_TEST(test_co2_uses_delta_over_outdoor);
  RUN_TEST(test_temperature_and_humidity_ranges);
  RUN_TEST(test_particles_caps);
  RUN_TEST(test_invalid_reading_is_falha_never_conforme);
  RUN_TEST(test_classify_nan_is_falha_and_saturation_is_fora);
  return UNITY_END();
}
