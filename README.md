# Ar Puro

> **Qualidade do ar interior medida de forma contínua, julgada pela
> ABNT NBR 17037:2023 e transformada no relatório de acompanhamento do
> PMOC — sem achismo.**

Todo edifício de uso público e coletivo com ar-condicionado é obrigado,
desde a **Lei 13.589/2018**, a manter um **PMOC** (Plano de Manutenção,
Operação e Controle). Na prática, o plano vira um documento assinado uma
vez e guardado na gaveta: ninguém sabe se o ar esteve dentro da norma
entre uma visita e outra — e a norma mudou: a antiga RE nº 9/2003 da
ANVISA foi revogada pela RDC nº 886/2024 e a referência passou a ser a
**ABNT NBR 17037:2023** (CO₂ até 700 ppm acima do ar externo, PM2,5 até
25 µg/m³, temperatura 21–26 °C, umidade 35–65%).

O **Ar Puro** fecha esse ciclo: um sensor por ambiente (ESP32 + SCD41 +
PMS5003), classificação parâmetro a parâmetro contra a norma, alerta
sustentado quando o ar sai do padrão e um **relatório de acompanhamento
do PMOC** gerado das leituras — conformidade no período, médias de 24 h,
inventário, calendário de manutenção com vencidos e recomendações.

**Demonstração (sem hardware):** https://manoelvictord.github.io/ar-puro/

## Captura de tela

![Captura de tela da interface do projeto](tests/visual-regression/baseline-desktop.png)

## O que ele faz

- **Mede o ar de verdade** — CO₂, temperatura e umidade (SCD41) e
  PM2,5/PM10 (PMS5003) por ambiente climatizado; o ESP32 classifica
  contra a NBR 17037 e publica por MQTT.
- **Julga pela norma vigente** — inclusive o CO₂ como **delta sobre o
  ar externo** (a mudança que mais reprova quem ainda usa o teto fixo
  de 1.000 ppm da norma revogada).
- **Alerta sem piscar** — desvio precisa se sustentar por 15 min para
  abrir o alerta e voltar à faixa com histerese por 10 min para fechar;
  falha de sensor alerta na hora. Buzzer e LED decidem no local, sem
  depender de rede; WhatsApp é opcional, via gateway.
- **Simula sem hardware** — a mesma física (balanço de massa de CO₂ e
  partículas) e os mesmos sensores simulados rodam no navegador:
  escritório, sala de aula lotada sem renovação, academia, clínica com
  filtro vencido, restaurante. Mude ocupação, renovação, filtro e
  setpoint e veja o carimbo de veredito mudar.
- **Gera o relatório do PMOC** — inventário de equipamentos (com a
  conta de TR e o alerta do responsável técnico acima de 5 TR),
  conformidade por parâmetro no período, médias de 24 h de partículas,
  calendário de manutenção (filtros, bandeja, serpentina, captação,
  dutos, análise laboratorial, calibração) e recomendações derivadas
  dos desvios. Baixa em Markdown, pronto para a pasta do plano.
- **Dimensiona a renovação** — a conta que o responsável técnico faz:
  quantos m³/h de ar externo a ocupação real precisa para ficar dentro
  de externo + 700 ppm.

## O caso clássico: a sala de aula que reprova sem ninguém ver

Sala com 32 alunos e split sem captação de ar externo: o CO₂ passa de
3.000 ppm no meio da manhã — mais que o dobro do limite da norma — e
ninguém percebe, porque CO₂ não tem cheiro. No simulador, esse cenário
abre por padrão: veja o alerta abrir, depois aumente a renovação e veja
o ambiente voltar para dentro da norma.

## Como usar

### Painel (sem hardware, agora)

1. Abra https://manoelvictord.github.io/ar-puro/
2. A sala de aula já começa fora da norma. Clique em **Simular 7 dias**
   e veja os alertas; depois arraste a **renovação de ar externo** para
   cima e simule de novo.
3. Em **Relatório de acompanhamento do PMOC**, clique em **Gerar
   relatório PMOC (.md)** e baixe o documento do período simulado.

### Simulador (código)

```bash
cd simulator
npm ci
npm test          # testes do núcleo (norma, física, alertas, PMOC, fuzz)
npm run typecheck
```

### Painel web (desenvolvimento)

```bash
cd web
npm ci
npm run dev       # Vite em http://localhost:5173
npm run build     # build de produção em web/dist
```

### Firmware ESP32

```bash
cd firmware
cp src/secrets.h.example src/secrets.h   # preencha Wi-Fi/MQTT/ambiente
pio run -e esp32dev -t upload            # grava no ESP32
pio test -e native                       # testes da lógica pura (Unity)
```

Fiação completa em [`docs/fiacao.md`](docs/fiacao.md); calibração e
limites de medição em [`docs/calibracao.md`](docs/calibracao.md); o
guia legal/técnico do PMOC em [`docs/pmoc-guia.md`](docs/pmoc-guia.md);
arquitetura em [`docs/architecture.md`](docs/architecture.md).

## Estrutura

```
simulator/   núcleo TypeScript: norma, física, sensores, alertas, PMOC
web/         painel Vite + TypeScript (zero deps de runtime, zero rede)
firmware/    ESP32 (PlatformIO): SCD41 + PMS5003 + MQTT + buzzer/LED
docs/        arquitetura, fiação, calibração, guia do PMOC
```

O painel importa o núcleo do simulador — não há segunda implementação
da regra. O firmware espelha a mesma classificação e o mesmo motor de
alertas em C++ puro, testado com as mesmas fronteiras.

## Limites honestos

- Não é análise laboratorial: fungos e bactérias (750 UFC/m³, relação
  interior/exterior) continuam exigindo coleta e laboratório semestral
  — o relatório trata isso como item de calendário, não como medição.
- Não substitui o responsável técnico habilitado do PMOC nem a leitura
  integral da ABNT NBR 17037:2023 (norma paga da ABNT; os valores aqui
  são os divulgados pela ABRAVA).
- Sensor de baixo custo tem erro declarado (ver
  [`docs/calibracao.md`](docs/calibracao.md)): perto da borda da faixa,
  confirme com instrumento de referência.
- O índice 0–100 do painel é indicador operacional do ar-puro; o que
  vale para o PMOC é o veredito por parâmetro.

## Segurança

- Nenhum dado pessoal é coletado: o painel é 100% local, sem conta,
  cookie, analytics ou requisição externa (CSP `connect-src 'none'`).
- Credenciais do firmware só em `secrets.h` local, nunca commitado.
- CI bloqueante: Gitleaks (histórico completo) com trava de
  configuração, TruffleHog `--verify`, Trivy, Semgrep + SARIF,
  `npm audit`, Socket.dev, ZAP DAST, OSSF Scorecard, `actions.lock`
  verificado, Zizmor, console do navegador silencioso verificado em
  Chromium headless.
- Dependabot alerts + security updates, secret scanning + push
  protection, reporte privado de vulnerabilidades — ver
  [`SECURITY.md`](SECURITY.md) e [`THREAT-MODEL.md`](THREAT-MODEL.md).
- **Canary token (A49):** tripwire de detecção — https://canarytokens.com/feedback/tags/terms/uzyc8ewyzrpkzxhxuq5lvyovs/post.jsp — PLANTADA 12/12/2026; se alguém acessar essa URL, um alerta vai para o e-mail de monitoramento. Nunca acesse a URL plantada.

## Licença

MIT — ver [`LICENSE`](LICENSE). Feito por Manoel Victor Duarte.


Matriz de camadas de testes (baseline A65): [docs/MATRIZ-TESTES.md](docs/MATRIZ-TESTES.md).
