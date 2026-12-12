// ar-puro — motor de alertas com histerese e sustentação (módulo puro).
// Mesmo algoritmo do simulador (simulator/src/alerts.ts): o desvio precisa
// se sustentar para abrir o alerta e voltar à faixa com histerese para
// fechar. Falha de sensor abre na hora (fail-closed).
#pragma once

#include "air.h"

enum class AlertKind {
  Co2Alto,
  Pm25Alto,
  Pm10Alto,
  UmidadeAlta,
  UmidadeBaixa,
  TemperaturaFora,
  FalhaSensor,
  Count,
};

struct AlertConfig {
  float sustainMinutes = 15.0f;
  float clearMinutes = 10.0f;
  float hysteresisFraction = 0.1f;
  // Intervalo nominal de amostragem. Gap maior que 2x zera a
  // sustentação/limpeza: tempo sem observação não é creditado.
  float expectedIntervalMinutes = 5.0f;
};

struct AlertTransition {
  AlertKind kind;
  bool opened;  // true = abriu, false = fechou
};

class AlertEngine {
 public:
  explicit AlertEngine(AlertConfig config = AlertConfig{});

  // Alimenta uma leitura no instante atMinute (monotônico). Escreve as
  // transições em `out` (capacidade outCapacity) e devolve quantas houve.
  int ingest(const AirReading& reading, float atMinute, AlertTransition* out,
             int outCapacity);

  bool isActive(AlertKind kind) const;
  int activeCount() const;

 private:
  struct Channel {
    bool active = false;
    float deviatingMinutes = 0.0f;
    float clearingMinutes = 0.0f;
  };

  AlertConfig config_;
  Channel channels_[static_cast<int>(AlertKind::Count)];
  float lastMinute_ = -1.0f;
};
