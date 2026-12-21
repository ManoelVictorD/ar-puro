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
#include <Preferences.h>
#include "esp09_guard.h"
#include "esp09_ota.h"
#include <HTTPClient.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <WiFiClient.h>
#include <WiFiClientSecure.h>
#include <Wire.h>
#include <esp_task_wdt.h>

#include <cmath>
#include <cstdio>
#include <cstring>

#include "air.h"
#include "mqtt_guard.h"
#include "alert.h"
#include "pms.h"

#if __has_include("secrets.h")
#include "secrets.h"
#else
#define WIFI_SSID ""
#define WIFI_PASSWORD ""
#define MQTT_BROKER "192.168.0.100"
#define MQTT_PORT 8883
#define MQTT_USER ""
#define MQTT_PASSWORD ""
#define MQTT_USE_TLS 1
#define MQTT_CA_CERT ""
#define MQTT_BENCH_PLAINTEXT_LOCAL 0
#define WHATSAPP_WEBHOOK_URL ""
#define WEBHOOK_CA_CERT ""
#define ROOM_NAME "Sala 204"
#define OUTDOOR_CO2_PPM 420
#endif

// secrets.h antigo (sem os campos novos) continua compilando, mas o
// padrão é SEGURO: TLS ligado na 8883; sem CA/credencial o MQTT é
// recusado (fail-closed) e o alerta local continua. Configuração antiga
// em claro (1883 com credencial) também é recusada — ver secrets.h.example.
#ifndef MQTT_USE_TLS
#define MQTT_USE_TLS 1
#endif
#ifndef MQTT_CA_CERT
#define MQTT_CA_CERT ""
#endif
#ifndef MQTT_BENCH_PLAINTEXT_LOCAL
#define MQTT_BENCH_PLAINTEXT_LOCAL 0
#endif
#ifndef WEBHOOK_CA_CERT
#define WEBHOOK_CA_CERT ""
#endif

static constexpr uint8_t kPinBuzzer = 25;
static constexpr uint8_t kPinLedGreen = 2;
static constexpr uint8_t kPinLedRed = 4;
static constexpr uint8_t kPinPmsRx = 16;

static constexpr const char* kMqttTopicTelemetry = "ar-puro/telemetria";
static constexpr const char* kMqttTopicAlert = "ar-puro/alerta";
static constexpr const char* kMqttTopicStatus = "ar-puro/status";
static constexpr unsigned long kSampleIntervalMs = 10UL * 1000UL;
static constexpr unsigned long kTelemetryIntervalMs = 60UL * 1000UL;
static constexpr unsigned long kBuzzerRepeatMs = 60UL * 1000UL;

static WiFiClient wifi_client;
static WiFiClientSecure wifi_client_secure;
static PubSubClient mqtt_client(wifi_client);
// Amostragem de 10 s: gap de rede/sensor maior que 20 s não credita tempo.
static AlertConfig MakeAlertConfig() {
  AlertConfig config;
  config.sustainMinutes = 15.0f;
  config.clearMinutes = 10.0f;
  config.hysteresisFraction = 0.1f;
  config.expectedIntervalMinutes = 10.0f / 60.0f;
  return config;
}
static AlertEngine alert_engine(MakeAlertConfig());
static bool mqtt_config_ok = false;
static bool webhook_config_ok = false;
static unsigned long next_wifi_attempt_ms = 0;
static unsigned long next_mqtt_attempt_ms = 0;
static unsigned long mqtt_backoff_ms = 15000UL;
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

// ---- Rede segura: MQTT só TLS 8883 com CA + credencial (ESP-09) ----
// Fail-closed: sem CA ou sem credencial por dispositivo, o MQTT é
// recusado no boot (alerta local continua) — senha e telemetria de
// ocupação nunca viajam em claro. Texto claro na 1883 só na bancada
// local explícita, sem credencial e sem comando (mqtt_guard.h).
static bool IsPrivateIpv4(const char* host) {
  unsigned int a = 0, b = 0, c = 0, d = 0;
  char tail = '\0';
  if (std::sscanf(host, "%u.%u.%u.%u%c", &a, &b, &c, &d, &tail) != 4) return false;
  if (a > 255 || b > 255 || c > 255 || d > 255) return false;
  return a == 10 || a == 127 || (a == 172 && b >= 16 && b <= 31) ||
         (a == 192 && b == 168);
}

static bool IsLanHost(const char* host) {
  if (IsPrivateIpv4(host)) return true;
  const std::size_t len = std::strlen(host);
  return len > 6 && std::strcmp(host + len - 6, ".local") == 0;
}

// Extrai o host de uma URL http(s)://host[:porta]/... para `out`.
static bool UrlHost(const char* url, char* out, std::size_t out_size) {
  const char* start = std::strstr(url, "://");
  if (start == nullptr) return false;
  start += 3;
  std::size_t n = 0;
  while (start[n] != '\0' && start[n] != '/' && start[n] != ':' &&
         start[n] != '?' && start[n] != '#') {
    if (n + 1 >= out_size) return false;
    out[n] = start[n];
    n += 1;
  }
  out[n] = '\0';
  return n > 0;
}

static bool ValidateNetworkConfig() {
  const arpuro::MqttTransport transport = arpuro::MqttTransportDecision(
      MQTT_USE_TLS != 0, MQTT_BENCH_PLAINTEXT_LOCAL != 0,
      MQTT_CA_CERT[0] != '\0', MQTT_USER[0] != '\0',
      MQTT_PASSWORD[0] != '\0', IsLanHost(MQTT_BROKER), MQTT_PORT);
  bool ok = MQTT_BROKER[0] != '\0' &&
            transport != arpuro::MqttTransport::kRefused;
  if (ok && transport == arpuro::MqttTransport::kTls) {
    wifi_client_secure.setCACert(MQTT_CA_CERT);
    wifi_client_secure.setHandshakeTimeout(5);
    mqtt_client.setClient(wifi_client_secure);
  }
  if (ok && transport == arpuro::MqttTransport::kBenchPlaintext) {
    Serial.println("ar-puro: BANCADA MQTT em texto claro (1883, sem credencial/comando) — modo inseguro, só para teste local.");
  }
  if (!ok && MQTT_BROKER[0] != '\0') {
    Serial.println("ar-puro: MQTT recusado — padrão seguro é TLS 8883 com MQTT_CA_CERT e MQTT_USER/MQTT_PASSWORD por dispositivo (sem setInsecure).");
  }
  mqtt_config_ok = ok;

  webhook_config_ok = false;
  if (WHATSAPP_WEBHOOK_URL[0] != '\0') {
    char host[128];
    const bool https = std::strncmp(WHATSAPP_WEBHOOK_URL, "https://", 8) == 0;
    const bool http = std::strncmp(WHATSAPP_WEBHOOK_URL, "http://", 7) == 0;
    if (https && WEBHOOK_CA_CERT[0] != '\0' && UrlHost(WHATSAPP_WEBHOOK_URL, host, sizeof(host))) {
      webhook_config_ok = true;
    } else if (http && UrlHost(WHATSAPP_WEBHOOK_URL, host, sizeof(host)) && IsLanHost(host)) {
      webhook_config_ok = true;
    } else {
      Serial.println("ar-puro: webhook recusado — https exige WEBHOOK_CA_CERT; http só na LAN.");
    }
  }
  return ok;
}

// Escape JSON de string (aspas, barra, controles) — ROOM_NAME livre não
// quebra nem injeta no payload.
static void JsonEscape(const char* in, char* out, std::size_t out_size) {
  std::size_t n = 0;
  for (std::size_t i = 0; in[i] != '\0' && n + 7 < out_size; i += 1) {
    const unsigned char ch = static_cast<unsigned char>(in[i]);
    if (ch == '"' || ch == '\\') {
      out[n++] = '\\';
      out[n++] = static_cast<char>(ch);
    } else if (ch < 0x20) {
      n += static_cast<std::size_t>(
          std::snprintf(out + n, out_size - n, "\\u%04x", ch));
    } else {
      out[n++] = static_cast<char>(ch);
    }
  }
  out[n] = '\0';
}

// Número JSON válido ou null em falha (nunca "nan"/"inf").
static void JsonNumber(float value, int decimals, char* out, std::size_t out_size) {
  if (!std::isfinite(value)) {
    std::snprintf(out, out_size, "null");
  } else if (decimals == 0) {
    std::snprintf(out, out_size, "%.0f", value);
  } else {
    std::snprintf(out, out_size, "%.1f", value);
  }
}

static void SendWhatsApp(const char* text) {
  if (!webhook_config_ok || WiFi.status() != WL_CONNECTED) return;
  char escaped[512];
  JsonEscape(text, escaped, sizeof(escaped));
  char body[560];
  std::snprintf(body, sizeof(body), "{\"text\":\"%s\"}", escaped);
  HTTPClient http;
  http.setConnectTimeout(3000);
  http.setTimeout(3000);
  bool begun = false;
  if (std::strncmp(WHATSAPP_WEBHOOK_URL, "https://", 8) == 0) {
    WiFiClientSecure secure;
    secure.setCACert(WEBHOOK_CA_CERT);
    secure.setHandshakeTimeout(5);
    begun = http.begin(secure, WHATSAPP_WEBHOOK_URL);
    if (begun) {
      http.addHeader("Content-Type", "application/json");
      http.POST(reinterpret_cast<uint8_t*>(body), std::strlen(body));
    }
    http.end();
    return;
  }
  begun = http.begin(WHATSAPP_WEBHOOK_URL);
  if (begun) {
    http.addHeader("Content-Type", "application/json");
    http.POST(reinterpret_cast<uint8_t*>(body), std::strlen(body));
  }
  http.end();
}

static void PublishTelemetry() {
  if (!mqtt_client.connected()) return;
  char room[128], co2[24], temp[24], hum[24], pm25[24], pm10[24];
  JsonEscape(ROOM_NAME, room, sizeof(room));
  JsonNumber(last_reading.co2Ppm, 0, co2, sizeof(co2));
  JsonNumber(last_reading.temperatureC, 1, temp, sizeof(temp));
  JsonNumber(last_reading.relativeHumidityPct, 0, hum, sizeof(hum));
  JsonNumber(last_reading.pm25UgM3, 0, pm25, sizeof(pm25));
  JsonNumber(last_reading.pm10UgM3, 0, pm10, sizeof(pm10));
  char payload[384];
  std::snprintf(
      payload, sizeof(payload),
      "{\"ambiente\":\"%s\",\"co2_ppm\":%s,\"temperatura_c\":%s,"
      "\"umidade_pct\":%s,\"pm25_ug_m3\":%s,\"pm10_ug_m3\":%s,"
      "\"veredito\":\"%s\",\"alertas_ativos\":%d}",
      room, co2, temp, hum, pm25, pm10,
      OverallName(overallStatus(last_reading)), alert_engine.activeCount());
  mqtt_client.publish(kMqttTopicTelemetry, payload, true);
}

static void PublishAlert(const AlertTransition& transition) {
  // Nome do ambiente sem quebra de linha: não injeta linha no alerta.
  char room[96];
  std::snprintf(room, sizeof(room), "%s", ROOM_NAME);
  for (char* c = room; *c != '\0'; c += 1) {
    if (*c == '\n' || *c == '\r') *c = ' ';
  }
  char text[320];
  std::snprintf(text, sizeof(text), "Ar Puro — %s: alerta %s (%s). CO2 %.0f ppm, PM2,5 %.0f ug/m3, umidade %.0f%%, %.1f C.",
                room, AlertKindName(transition.kind),
                transition.opened ? "abriu" : "fechou", last_reading.co2Ppm,
                last_reading.pm25UgM3, last_reading.relativeHumidityPct,
                last_reading.temperatureC);
  if (mqtt_client.connected()) {
    mqtt_client.publish(kMqttTopicAlert, text, false);
  }
  if (transition.opened) SendWhatsApp(text);
}

static void ConnectNetwork() {
  // Máquina de estados com backoff: a rede nunca bloqueia a medição.
  // Wi-Fi: uma tentativa a cada 30 s. MQTT: 15 s dobrando até 60 s,
  // com timeout de socket curto.
  if (WIFI_SSID[0] == '\0') return;  // modo só local
  const unsigned long now = millis();
  if (WiFi.status() != WL_CONNECTED) {
    if (now < next_wifi_attempt_ms) return;
    next_wifi_attempt_ms = now + 30000UL;
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    return;
  }
  if (!mqtt_config_ok || mqtt_client.connected()) return;
  if (now < next_mqtt_attempt_ms) return;
  mqtt_client.setServer(MQTT_BROKER, MQTT_PORT);
  mqtt_client.setSocketTimeout(2);
  // LWT (ESP-09): queda do aparelho vira "offline" retido no broker;
  // ao conectar, "online" retido substitui. Sem isso o painel mostra
  // telemetria velha como se o sensor estivesse vivo.
  const bool connected = MQTT_USER[0] != '\0'
      ? mqtt_client.connect("ar-puro", MQTT_USER, MQTT_PASSWORD,
                            kMqttTopicStatus, 1, true, "offline")
      : mqtt_client.connect("ar-puro", kMqttTopicStatus, 1, true,
                            "offline");
  if (connected) {
    mqtt_client.publish(kMqttTopicStatus, "online", true);
    mqtt_backoff_ms = 15000UL;
  } else {
    next_mqtt_attempt_ms = now + mqtt_backoff_ms;
    if (mqtt_backoff_ms < 60000UL) mqtt_backoff_ms *= 2;
  }
}

// ESP-09 (2026-12-21): sequencia monotonica de versao persistida em
// NVS (anti-rollback). Downgrade detectado na partida fica registrado
// e sinalizado; a recusa na instalacao exige OTA assinado A/B e
// secure boot em hardware, aberto nomeado em docs/ESPECIALISTAS.md.
// O alerta local nunca e desligado por isto: aparelho de seguranca
// mudo e pior que aparelho em versao antiga sinalizada.
static constexpr uint32_t kFirmwareSeqEsp09 = 2;
static bool g_downgrade_detectado_esp09 = false;
static void VerificarAntiRollbackEsp09() {
  Preferences prefs_esp09;
  prefs_esp09.begin("esp09", false);
  const uint32_t persistida = prefs_esp09.getUInt("fw_seq", 0);
  if (arpuro::DecidirVersao(kFirmwareSeqEsp09, persistida) ==
      arpuro::DecisaoVersao::kDowngradeRecusado) {
    g_downgrade_detectado_esp09 = true;
    Serial.println("ESP-09: downgrade recusado, sequencia persistida maior");
  }
  // A sequencia persistida so avanca na confirmacao de saude da
  // imagem (Esp09OtaSaudeTick no loop): imagem nova que nao
  // confirma retorna a anterior sem virar downgrade.
  prefs_esp09.end();
  Serial.printf("ESP-09: sequencia %u, downgrade detectado: %s\n",
                static_cast<unsigned>(kFirmwareSeqEsp09),
                g_downgrade_detectado_esp09 ? "sim" : "nao");
}

void setup() {
  VerificarAntiRollbackEsp09();
  Serial.begin(115200);
  // Watchdog de tarefa (ESP-09): loop travado por mais de 30 s reinicia
  // o aparelho em vez de congelar o alerta local em silencio.
  esp_task_wdt_init(30, true);
  esp_task_wdt_add(nullptr);
  ValidateNetworkConfig();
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
  arpuro::ota_aparelho::Esp09OtaSaudeTick(kFirmwareSeqEsp09);
  esp_task_wdt_reset();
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
