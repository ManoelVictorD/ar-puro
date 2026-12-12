# Fiação — ESP32 + SCD41 + PMS5003

> Desligue tudo antes de ligar. Confira a tensão de cada módulo no
> datasheet da sua placa — clones variam.

## Componentes

| Item | Papel | Observação |
|---|---|---|
| ESP32 DevKit (30/38 pinos) | Cérebro | Wi-Fi 2,4 GHz |
| SCD41 (módulo I2C) | CO₂, temperatura, umidade | 3,3 V; endereço I2C 0x62 |
| PMS5003 (Plantower) | PM1,0 / PM2,5 / PM10 | Alimentação 5 V; UART 9600 8N1, nível lógico 3,3 V |
| Buzzer ativo 3,3–5 V | Alerta local | GPIO 25 |
| LED verde + resistor 220 Ω | Ar conforme | GPIO 2 |
| LED vermelho + resistor 220 Ω | Fora da norma / falha | GPIO 4 |
| Fonte 5 V / 2 A | Alimentação | O PMS5003 tem ventoinha: não alimente pelo pino 3,3 V |

## Ligações

### SCD41 (I2C)

| SCD41 | ESP32 |
|---|---|
| VCC | 3,3 V |
| GND | GND |
| SDA | GPIO 21 |
| SCL | GPIO 22 |

Módulos SCD41 comerciais já trazem pull-ups de I2C. Se o seu não tiver,
adicione 4,7 kΩ de SDA e SCL para 3,3 V.

### PMS5003 (UART)

O conector do PMS5003 é um JST de 8 vias. Use o cabo adaptador que
acompanha o sensor e ligue só o necessário:

| PMS5003 | ESP32 |
|---|---|
| VCC (5 V) | VIN / 5 V |
| GND | GND |
| TX | GPIO 16 (UART2 RX) |
| RX | não ligado (modo ativo: o sensor transmite sozinho) |
| SET / RESET | não ligados (ou 3,3 V para manter ativo) |

O firmware lê o fluxo contínuo de quadros de 32 bytes, valida
cabeçalho, comprimento e checksum, e descarta quadro corrompido
inteiro. Sem quadro válido por mais de 30 s, o estado vira FALHA.

### Buzzer e LEDs

| Item | ESP32 |
|---|---|
| Buzzer (+) | GPIO 25 |
| Buzzer (−) | GND |
| LED verde (ânodo, via 220 Ω) | GPIO 2 |
| LED vermelho (ânodo, via 220 Ω) | GPIO 4 |
| Cátodos | GND |

## Posicionamento no ambiente

- Altura da zona de respiração dos ocupantes (1,2–1,5 m), longe da
  saída direta do ar-condicionado e de portas/janelas — o sensor mede o
  ar que as pessoas respiram, não o jato do equipamento.
- O PMS5003 precisa de fluxo livre de ar nas aberturas; não encoste em
  parede nem vede a caixa.
- Não exponha o SCD41 a sol direto nem a fonte de calor: a temperatura
  dele entra no veredito.
- Um ponto de medição por ambiente climatizado. Ambiente grande ou com
  ocupação desigual pede mais de um ponto — o relatório do PMOC trata
  cada ambiente separadamente.

## Primeira ligação

1. Copie `firmware/src/secrets.h.example` para `firmware/src/secrets.h`
   e preencha Wi-Fi, broker MQTT, nome do ambiente e o CO₂ externo de
   referência.
2. Grave: `pio run -e esp32dev -t upload` (dentro de `firmware/`).
3. Ao ligar, o LED vermelho acende até a primeira leitura válida
   (estado FALHA é o ponto de partida — fail-closed). Em ~10 s o SCD41
   entrega a primeira medição e o LED reflete o veredito.
4. Telemetria em `ar-puro/telemetria` (JSON, retained) e alertas em
   `ar-puro/alerta`, se houver broker configurado.
