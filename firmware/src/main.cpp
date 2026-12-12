// ar-puro — firmware ESP32.
//
// Mede a qualidade do ar de UM ambiente climatizado com SCD41 (CO2,
// temperatura, umidade — I2C) e PMS5003 (PM2,5/PM10 — UART), classifica
// contra a ABNT NBR 17037:2023, publica telemetria por MQTT e alerta
// (buzzer + LED locais; WhatsApp via gateway, se configurado) quando um
// parâmetro sai da norma de forma sustentada. É a ponta de medição do
// PMOC exigido pela Lei 13.589/2018.
//
// SEGURANÇA (ler antes de ligar):
// - Protótipo de monitoramento, NÃO é instrumento de análise laboratorial
//   nem substitui o responsável técnico do PMOC. Fungos/bactérias
//   continuam exigindo coleta e laboratório (ver docs/pmoc-guia.md).
// - A decisão de alerta é LOCAL: se o Wi-Fi/MQTT cair, buzzer e LED
//   continuam. A rede só serve para telemetria e WhatsApp.
// - Fail-closed: sensor sem leitura válida → estado FALHA e alerta
//   imediato, nunca "ar conforme" inventado.
// - Nenhuma credencial no código: Wi-Fi, MQTT e o gateway vivem em
//   secrets.h (a partir de secrets.h.example, nunca commitado). Sem
//   secrets.h, compila com placeholders e funciona só localmente.
// - O webhook recebe só o texto do alerta — nenhum dado pessoal além do
//   nome do ambiente configurado por você.
//
// Pinos (ver docs/fiacao.md):
//   SCD41 SDA -> GPIO 21 | SCD41 SCL -> GPIO 22 (I2C, 3,3 V)
//   PMS5003 TX -> GPIO 16 (UART2 RX, 5 V no sensor, nível lógico 3,3 V)
//   Buzzer -> GPIO 25 | LED verde -> GPIO 2 | LED vermelho -> GPIO 4
#include <Arduino.h>
#include <HTTPClient.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <Wire.h>

#include <cmath>
#include <cstdio>
#include <cstring>

#include "air.h"
#include "alert.h"
#include "pms.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define MQTT_BROKER "192.168.0.100"
#define MQTT_PORT 1883
#define MQTT_USER ""
#define MQTT_PASSWORD ""
#define WHATSAPP_WEBHOOK_URL ""
#define ROOM_NAME "Sala 204"
#define OUTDOOR_CO2_PPM 420
#endif

static constexpr uint8_t kPinBuzzer = 25;
static constexpr uint8_t kPinLedGreen = 2;
static constexpr uint8_t kPinLedRed = 4;
static constexpr uint8_t kPinPmsRx = 16;

static constexpr const char* kMqttTopicTelemetry = "ar-puro/telemetria";
static constexpr const char* kMqttTopicAlert = "ar-puro/alerta";
static constexpr unsigned long kSampleIntervalMs = 10UL * 1000UL;
static constexpr unsigned long kTelemetryIntervalMs = 60UL * 1000UL;
static constexpr unsigned long kBuzzerRepeatMs = 60UL * 1000UL;

static WiFiClient wifi_client;
static PubSubClient mqtt_client(wifi_client);
static AlertEngine alert_engine;
static PmsStreamParser pms_parser;
static PmsReading last_pms{0, 0, 0};
static bool pms_valid = false;
static unsigned long last_pms_ms = 0;
static AirReading last_reading{NAN, NAN, NAN, OUTDOOR_CO2_PPM, NAN, NAN};
static unsigned long last_sample_ms = 0;
static unsigned long last_telemetry_ms = 0;
static unsigned long last_buzzer_ms = 0;

// ---- SCD41 (Sensirion) por I2C, sem biblioteca externa ----
// Endereço 0x62. Comandos de 16 bits; cada palavra de 16 bits da resposta
// vem seguida de CRC-8 (polinômio 0x31, init 0xFF).
static constexpr uint8_t kScd41Address = 0x62;

static uint8_t Scd41Crc(const uint8_t* data, std::size_t length) {
  uint8_t crc = 0xFF;
  for (std::size_t i = 0; i < length; i += 1) {
    crc ^= data[i];
    for (int bit = 0; bit < 8; bit += 1) {
      crc = (crc & 0x80) ? static_cast<uint8_t>((crc << 1) ^ 0x31)
                         : static_cast<uint8_t>(crc << 1);
    }
  }
  return crc;
}

static bool Scd41Command(uint16_t command) {
  Wire.beginTransmission(kScd41Address);
  Wire.write(static_cast<uint8_t>(command >> 8));
  Wire.write(static_cast<uint8_t>(command & 0xFF));
  return Wire.endTransmission() == 0;
}

static bool Scd41ReadMeasurement(float& co2_ppm, float& temperature_c,
                                float& humidity_pct) {
  // get_data_ready_status (0xE4B8): 11 bits baixos != 0 → há dado.
  if (!Scd41Command(0xE4B8)) return false;
  delay(1);
  if (Wire.requestFrom(kScd41Address, static_cast<uint8_t>(3)) != 3) return false;
  uint8_t ready[3] = {static_cast<uint8_t>(Wire.read()),
                      static_cast<uint8_t>(Wire.read()),
                      static_cast<uint8_t>(Wire.read())};
  if (Scd41Crc(ready, 2) != ready[2]) return false;
  const uint16_t ready_word =
      static_cast<uint16_t>((ready[0] << 8) | ready[1]);
  if ((ready_word & 0x07FF) == 0) return false;  // ainda medindo

  // read_measurement (0xEC05): CO2, temperatura, umidade (3 palavras+CRC).
  if (!Scd41Command(0xEC05)) return false;
  delay(1);
  if (Wire.requestFrom(kScd41Address, static_cast<uint8_t>(9)) != 9) return false;
  uint8_t data[9];
  for (int i = 0; i < 9; i += 1) data[i] = static_cast<uint8_t>(Wire.read());
  for (int word = 0; word < 3; word += 1) {
    if (Scd41Crc(data + word * 3, 2) != data[word * 3 + 2]) return false;
  }
  const uint16_t co2_word = static_cast<uint16_t>((data[0] << 8) | data[1]);
  const uint16_t temp_word = static_cast<uint16_t>((data[3] << 8) | data[4]);
  const uint16_t hum_word = static_cast<uint16_t>((data[6] << 8) | data[7]);
  co2_ppm = static_cast<float>(co2_word);
  temperature_c = -45.0f + 175.0f * static_cast<float>(temp_word) / 65535.0f;
  humidity_pct = 100.0f * static_cast<float>(hum_word) / 65535.0f;
  return true;
}

static const char* OverallName(OverallStatus status) {
  switch (status) {
    case OverallStatus::Conforme: return "conforme";
    case OverallStatus::Atencao: return "atencao";
    case OverallStatus::NaoConforme: return "nao_conforme";
    default: return "falha";
  }
}

static const char* AlertKindName(AlertKind kind) {
  switch (kind) {
    case AlertKind::Co2Alto: return "co2_alto";
    case AlertKind::Pm25Alto: return "pm25_alto";
    case AlertKind::Pm10Alto: return "pm10_alto";
    case AlertKind::UmidadeAlta: return "umidade_alta";
    case AlertKind::UmidadeBaixa: return "umidade_baixa";
    case AlertKind::TemperaturaFora: return "temperatura_fora";
    default: return "falha_sensor";
  }
}

static void Beep(uint16_t freq_hz, uint16_t ms) {
  tone(kPinBuzzer, freq_hz, ms);
  delay(ms + 80);
}

static void SendWhatsApp(const char* text) {
  // Sem gateway configurado, não há para onde enviar — o buzzer local
  // continua sendo o alerta. O texto nunca vai para o log serial.
  if (WHATSAPP_WEBHOOK_URL[0] == '\0' || WiFi.status() != WL_CONNECTED) return;
  HTTPClient http;
  http.begin(WHATSAPP_WEBHOOK_URL);
  http.addHeader("Content-Type", "application/json");
  char body[320];
  std::snprintf(body, sizeof(body), "{\"text\":\"%s\"}", text);
  http.POST(reinterpret_cast<uint8_t*>(body), std::strlen(body));
  http.end();
}

static void PublishTelemetry() {
  if (!mqtt_client.connected()) return;
  char payload[256];
  std::snprintf(
      payload, sizeof(payload),
      "{\"ambiente\":\"%s\",\"co2_ppm\":%.0f,\"temperatura_c\":%.1f,"
      "\"umidade_pct\":%.0f,\"pm25_ug_m3\":%.0f,\"pm10_ug_m3\":%.0f,"
      "\"veredito\":\"%s\",\"alertas_ativos\":%d}",
      ROOM_NAME, last_reading.co2Ppm, last_reading.temperatureC,
      last_reading.relativeHumidityPct, last_reading.pm25UgM3,
      last_reading.pm10UgM3, OverallName(overallStatus(last_reading)),
      alert_engine.activeCount());
  mqtt_client.publish(kMqttTopicTelemetry, payload, true);
}

static void PublishAlert(const AlertTransition& transition) {
  char text[256];
  std::snprintf(text, sizeof(text), "Ar Puro — %s: alerta %s (%s). CO2 %.0f ppm, PM2,5 %.0f ug/m3, umidade %.0f%%, %.1f C.",
                ROOM_NAME, AlertKindName(transition.kind),
                transition.opened ? "abriu" : "fechou", last_reading.co2Ppm,
                last_reading.pm25UgM3, last_reading.relativeHumidityPct,
                last_reading.temperatureC);
  if (mqtt_client.connected()) {
    mqtt_client.publish(kMqttTopicAlert, text, false);
  }
  if (transition.opened) SendWhatsApp(text);
}

static void ConnectNetwork() {
  if (WIFI_SSID[0] == '\0') return;  // modo só local
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    return;  // não bloqueia o loop esperando a rede
  }
  if (!mqtt_client.connected()) {
    mqtt_client.setServer(MQTT_BROKER, MQTT_PORT);
    if (MQTT_USER[0] != '\0') {
      mqtt_client.connect("ar-puro", MQTT_USER, MQTT_PASSWORD);
    } else {
      mqtt_client.connect("ar-puro");
    }
  }
}

void setup() {
  pinMode(kPinBuzzer, OUTPUT);
  pinMode(kPinLedGreen, OUTPUT);
  pinMode(kPinLedRed, OUTPUT);
  digitalWrite(kPinLedGreen, LOW);
  digitalWrite(kPinLedRed, HIGH);  // até a primeira leitura válida: FALHA

  Wire.begin(21, 22);
  Wire.setClock(100000);
  Scd41Command(0x3F86);  // stop_periodic_measurement (estado conhecido)
  delay(500);
  Scd41Command(0x21B1);  // start_periodic_measurement (5 s por leitura)

  Serial2.begin(9600, SERIAL_8N1, kPinPmsRx, -1);
}

void loop() {
  const unsigned long now = millis();

  // PMS5003: fluxo contínuo de quadros; guarda o último válido.
  while (Serial2.available() > 0) {
    PmsReading parsed{0, 0, 0};
    if (pms_parser.feed(static_cast<uint8_t>(Serial2.read()), parsed)) {
      last_pms = parsed;
      pms_valid = true;
      last_pms_ms = now;
    }
  }
  // Sem quadro válido há mais de 30 s, o PMS é considerado em falha.
  if (pms_valid && now - last_pms_ms > 30000UL) pms_valid = false;

  if (now - last_sample_ms >= kSampleIntervalMs) {
    last_sample_ms = now;
    float co2 = NAN, temperature = NAN, humidity = NAN;
    const bool scd_ok = Scd41ReadMeasurement(co2, temperature, humidity);
    last_reading.temperatureC = scd_ok ? temperature : NAN;
    last_reading.relativeHumidityPct = scd_ok ? humidity : NAN;
    last_reading.co2Ppm = scd_ok ? co2 : NAN;
    last_reading.co2OutdoorPpm = OUTDOOR_CO2_PPM;
    last_reading.pm25UgM3 = pms_valid ? static_cast<float>(last_pms.pm25UgM3) : NAN;
    last_reading.pm10UgM3 = pms_valid ? static_cast<float>(last_pms.pm10UgM3) : NAN;

    AlertTransition transitions[7];
    const int count = alert_engine.ingest(
        last_reading, static_cast<float>(now) / 60000.0f, transitions, 7);
    for (int i = 0; i < count && i < 7; i += 1) {
      PublishAlert(transitions[i]);
      if (transitions[i].opened) {
        Beep(660, 180);
        Beep(660, 180);
      }
    }

    const OverallStatus status = overallStatus(last_reading);
    digitalWrite(kPinLedGreen, status == OverallStatus::Conforme ? HIGH : LOW);
    digitalWrite(kPinLedRed,
                 status == OverallStatus::NaoConforme ||
                         status == OverallStatus::Falha
                     ? HIGH
                     : LOW);
  }

  // Buzzer de lembrete enquanto houver alerta ativo (1×/min).
  if (alert_engine.activeCount() > 0 && now - last_buzzer_ms >= kBuzzerRepeatMs) {
    last_buzzer_ms = now;
    Beep(520, 180);
  }

  ConnectNetwork();
  if (mqtt_client.connected()) mqtt_client.loop();
  if (now - last_telemetry_ms >= kTelemetryIntervalMs) {
    last_telemetry_ms = now;
    PublishTelemetry();
  }

  delay(20);
}
