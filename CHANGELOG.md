# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui
(formato inspirado em Keep a Changelog; datas em America/Sao_Paulo).

## [Não publicado]

### Segurança

- **MQTT no padrão seguro (ESP-09, 2026-12-18):** o padrão entregue era
  texto claro na porta 1883 com TLS opcional — credencial e telemetria
  legíveis na LAN. Agora o padrão é TLS na 8883 com CA fixada
  (`MQTT_CA_CERT`) e credencial por dispositivo, fail-closed sem CA ou
  sem credencial (decisão pura `MqttTransportDecision` em
  `firmware/src/mqtt_guard.h`, com testes Unity). Texto claro na 1883 só
  com a flag explícita de bancada local `MQTT_BENCH_PLAINTEXT_LOCAL=1`,
  broker na LAN, sem credencial real e sem comando MQTT — modo de teste
  inseguro, nunca instalação. Configuração antiga em claro é recusada
  no boot (alerta local continua); migre o broker para TLS 8883 e
  preencha CA + usuário/senha em `secrets.h`.
