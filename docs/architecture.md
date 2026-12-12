# Arquitetura — ar-puro

Três camadas, um só algoritmo de decisão. O painel, o simulador e o
firmware concordam sobre o que é "fora da norma" porque compartilham a
mesma lógica — escrita uma vez em TypeScript, espelhada em C++ puro e
testada nas duas linguagens com as mesmas fronteiras.

```
┌─────────────────────────────┐   ┌──────────────────────────────┐
│ web/ (Vite + TypeScript)    │   │ firmware/ (ESP32, PlatformIO)│
│ painel + simulador + PMOC   │   │ SCD41 (I2C) + PMS5003 (UART) │
│ zero deps de runtime        │   │ buzzer + LED + MQTT + webhook│
└──────────────┬──────────────┘   └──────────────┬───────────────┘
               │ importa                          │ espelha
┌──────────────▼──────────────┐   ┌──────────────▼───────────────┐
│ simulator/ (TypeScript)     │   │ firmware/src/*.cpp (puro)    │
│ standards · room · sensor   │   │ air · alert · pms            │
│ alerts · pmoc · scenarios   │   │ testes Unity (alvo native)   │
│ testes Vitest + fuzz        │   │                              │
└─────────────────────────────┘   └──────────────────────────────┘
```

## simulator/ — o núcleo

| Módulo | Responsabilidade |
|---|---|
| `standards.ts` | Limites da ABNT NBR 17037:2023, classificação por parâmetro (conforme/atenção/fora/falha), veredito geral, índice operacional 0–100. Fail-closed: leitura inválida é falha, nunca conformidade. |
| `room.ts` | Física do ambiente bem misturado: balanço de massa de CO₂ e partículas (solução analítica por passo), regime permanente, vazão de ar externo necessária para o limite de +700 ppm. |
| `sensor.ts` | SCD41/PMS5003 simulados: ruído gaussiano com semente (determinístico), deriva de calibração, falha injetável, offset de calibração em ar externo. |
| `alerts.ts` | Motor de alertas com histerese e tempo de sustentação; falha de sensor alerta na hora. |
| `pmoc.ts` | Relatório de acompanhamento do PMOC: conformidade por parâmetro, médias de 24 h, calendário de manutenção, recomendações, Markdown. |
| `scenarios.ts` | Ambientes prontos (escritório, sala de aula, academia, clínica, restaurante). |

Sem relógio, sem rede, sem aleatoriedade não semeada: o mesmo cenário
produz a mesma série em qualquer máquina — é o que torna o teste
reprodutível e a demonstração estável.

## web/ — o painel

Vite + TypeScript, **zero dependências de runtime e zero requisições
externas** (CSP `connect-src 'none'`). Importa o núcleo do simulador
diretamente — não há segunda implementação da regra no front-end. Todo
dado variável entra no DOM por `textContent` (nunca `innerHTML`).
Gráficos em canvas 2D próprio. O relatório PMOC é gerado no navegador e
baixado como Markdown; nada sai da máquina do usuário.

## firmware/ — o ESP32

- `air.cpp`, `alert.cpp`, `pms.cpp`: módulos puros (sem Arduino),
  testados no alvo `native` com Unity — classificação NBR 17037, motor
  de alertas com histerese e parser do quadro PMS5003 com checksum.
- `main.cpp`: SCD41 por I2C direto (comandos e CRC-8 do datasheet, sem
  biblioteca externa), PMS5003 por UART2, LED verde/vermelho, buzzer,
  telemetria MQTT (PubSubClient) e alerta por webhook (WhatsApp).
- **Decisão local**: sem Wi-Fi/MQTT, buzzer e LED continuam. A rede só
  carrega telemetria e o texto do alerta.
- Credenciais só em `secrets.h` (nunca commitado); sem ele, o firmware
  compila em modo só local.

## Decisões e limites

- **CO₂ como delta**: a NBR 17037 limita o CO₂ interno a 700 ppm acima
  do externo. O firmware usa a referência externa configurada
  (`OUTDOOR_CO2_PPM`); instalações sérias medem o externo na captação
  com um segundo sensor.
- **Partículas instantâneas vs média de 24 h**: a norma referencia
  médias de 24 h. A classificação instantânea é o indicador operacional;
  o relatório calcula as médias de 24 h da janela final.
- **Índice 0–100**: indicador operacional do ar-puro para leitura
  rápida — não é índice da norma. O que vale para o PMOC é o veredito
  por parâmetro.
- **Sem back-end**: por desenho. O painel é estático e o firmware fala
  com o broker local do prédio. Quem quiser histórico centralizado
  assina o tópico MQTT `ar-puro/telemetria` no seu próprio sistema.
