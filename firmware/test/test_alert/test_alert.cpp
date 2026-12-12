// Testes Unity do motor de alertas (firmware/src/alert.h/.cpp).
// Espelham simulator/src/alerts.test.ts — histerese e sustentação.
#include <unity.h>

#include <cmath>

#include "alert.h"

void setUp() {}
void tearDown() {}

static AirReading base() {
  return AirReading{23.5f, 50.0f, 800.0f, 420.0f, 10.0f, 18.0f};
}

void test_short_deviation_does_not_alert() {
  AlertEngine engine(AlertConfig{15.0f, 10.0f, 0.1f});
  AirReading high = base();
  high.co2Ppm = 1500.0f;
  AlertTransition out[7];
  int total = 0;
  for (float minute = 0; minute <= 10; minute += 5) {
    total += engine.ingest(high, minute, out, 7);
  }
  TEST_ASSERT_EQUAL_INT(0, total);
  TEST_ASSERT_FALSE(engine.isActive(AlertKind::Co2Alto));
}

void test_sustained_deviation_alerts_once() {
  AlertEngine engine(AlertConfig{15.0f, 10.0f, 0.1f});
  AirReading high = base();
  high.co2Ppm = 1500.0f;
  AlertTransition out[7];
  int total = 0;
  for (float minute = 0; minute <= 60; minute += 5) {
    total += engine.ingest(high, minute, out, 7);
  }
  TEST_ASSERT_EQUAL_INT(1, total);
  TEST_ASSERT_TRUE(engine.isActive(AlertKind::Co2Alto));
}

void test_hysteresis_prevents_flapping() {
  AlertEngine engine(AlertConfig{0.0f, 10.0f, 0.1f});
  AirReading high = base();
  high.co2Ppm = 1500.0f;
  AlertTransition out[7];
  engine.ingest(high, 0, out, 7);
  engine.ingest(high, 1, out, 7);
  TEST_ASSERT_TRUE(engine.isActive(AlertKind::Co2Alto));
  // +660 sobre o externo: dentro do limite, fora da histerese (630).
  AirReading borderline = base();
  borderline.co2Ppm = 1080.0f;
  for (float minute = 2; minute <= 30; minute += 2) {
    engine.ingest(borderline, minute, out, 7);
  }
  TEST_ASSERT_TRUE(engine.isActive(AlertKind::Co2Alto));
  // Volta ao normal: fecha após o tempo de limpeza.
  for (float minute = 32; minute <= 60; minute += 2) {
    engine.ingest(base(), minute, out, 7);
  }
  TEST_ASSERT_FALSE(engine.isActive(AlertKind::Co2Alto));
}

void test_sensor_failure_alerts_immediately() {
  AlertEngine engine;
  AirReading broken = base();
  broken.co2Ppm = NAN;
  AlertTransition out[7];
  const int count = engine.ingest(broken, 0, out, 7);
  TEST_ASSERT_EQUAL_INT(1, count);
  TEST_ASSERT_TRUE(out[0].kind == AlertKind::FalhaSensor);
  TEST_ASSERT_TRUE(out[0].opened);
}

void test_invalid_config_falls_back_to_safe_defaults() {
  AlertEngine engine(AlertConfig{-5.0f, -5.0f, 9.0f});
  AirReading high = base();
  high.co2Ppm = 1500.0f;
  AlertTransition out[7];
  int total = 0;
  for (float minute = 0; minute <= 30; minute += 5) {
    total += engine.ingest(high, minute, out, 7);
  }
  TEST_ASSERT_EQUAL_INT(1, total);  // sustentação padrão de 15 min
}

void test_gap_does_not_credit_unobserved_time() {
  AlertEngine engine(AlertConfig{15.0f, 10.0f, 0.1f, 5.0f});
  AirReading high = base();
  high.co2Ppm = 1500.0f;
  AlertTransition out[7];
  engine.ingest(base(), 0, out, 7);
  TEST_ASSERT_EQUAL_INT(0, engine.ingest(high, 100, out, 7));
  TEST_ASSERT_FALSE(engine.isActive(AlertKind::Co2Alto));
  // Relógio para trás não reconta.
  AlertEngine engine2(AlertConfig{15.0f, 10.0f, 0.1f, 5.0f});
  engine2.ingest(high, 50, out, 7);
  engine2.ingest(high, 40, out, 7);
  TEST_ASSERT_EQUAL_INT(0, engine2.ingest(high, 55, out, 7));
  TEST_ASSERT_FALSE(engine2.isActive(AlertKind::Co2Alto));
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_short_deviation_does_not_alert);
  RUN_TEST(test_sustained_deviation_alerts_once);
  RUN_TEST(test_hysteresis_prevents_flapping);
  RUN_TEST(test_sensor_failure_alerts_immediately);
  RUN_TEST(test_invalid_config_falls_back_to_safe_defaults);
  RUN_TEST(test_gap_does_not_credit_unobserved_time);
  return UNITY_END();
}
