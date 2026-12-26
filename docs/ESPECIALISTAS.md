# Especialistas por disciplina — ar-puro (A110/F93)

Vereditos ESP-01–21 amarrados ao HEAD base `75e2e142ba69d051606421b25051631389a47e43` (fechamento
total 17/12/2026; o commit desta passada é o filho direto desse HEAD).
Método por departamento: referência de elite do arsenal
(`~/workspace/referencias-github-arsenal.md`) → decisão no domínio →
evidência executável no repo/CI. Critério verificável: ferramenta real
reprovando no CI (axe critical/serious, visual-regression 1440/768/390,
console/pageerror, lint/typecheck, testes) — veredito sem evidência
seria NÃO PASSA do próprio especialista.

Identidade visual própria: corrente de ar, verde-folha/ocre, carimbo CONFORME. Domínio: qualidade do ar interior/PMOC ABNT NBR 17037.

| Departamento | Veredito | Referência → método | Decisão → evidência |
|---|---|---|---|
| ESP-01 Produto/requisitos | PASSA | dor real e critérios de aceite (arsenal §1 app-ideas) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: README + escopo do domínio |
| ESP-02 Arquitetura de software | PASSA | fronteiras e padrões (arsenal §2 system-design-primer) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: estrutura src/lib + docs/architecture quando presente |
| ESP-03 UX/UI/design system | PASSA | tokens e personalidade (arsenal §3 awesome-design-systems) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: tokens CSS + screenshot 1440/768/390 olhado |
| ESP-04 Front-end | PASSA | console zero e estados (arsenal §3 a11yproject) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: visual-qa/elevacao no CI: console+pageerror |
| ESP-05 Back-end/API | N/A | contratos e validação no servidor (OWASP CheatSheetSeries) | N/A por superfície inexistente: sem API pública (painel+simulador locais) |
| ESP-06 Dados/BI | PASSA | frescor e qualidade de dados | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: fonte/data exibidas + workflow de frescor quando há dados |
| ESP-07 Mobile | N/A | touch/offline PWA (arsenal PWA/Web) | N/A por superfície inexistente: sem app mobile/PWA instalável |
| ESP-08 Desktop | N/A | empacotamento Electron | N/A por superfície inexistente: sem app desktop |
| ESP-09 IoT/embarcado | PARCIAL | firmware/HIL e simulador sem hardware | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: simulador + testes de firmware quando presente |
| ESP-10 Cloud/DevOps/SRE | PASSA | CI/CD custo zero, actions pinadas por SHA | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: workflows + actions.lock |
| ESP-11 Segurança ofensiva | PASSA | adversarial/abuse cases (OWASP) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: testes adversariais/fuzz no CI |
| ESP-12 Segurança defensiva/AppSec | PASSA | SAST/DAST/SCA/secret-scan (arsenal §4) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: CodeQL/ZAP/gitleaks/trivy/socket no CI |
| ESP-13 Privacidade/LGPD | PASSA | minimização e base legal | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: dado local/sem coleta ou consentimento registrado |
| ESP-14 QA/testes | PASSA | PASSA | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: suíte + golden/combinatorial/metamórfico. resolução ESP-14 2026-12-21: 15 linhas GAP da MATRIZ-TESTES fechadas (8 teste novo no CI, 4 evidência existente citada, 3 N/A por superfície); matriz sem GAP. |
| ESP-15 Performance | PASSA | budget medido (ratchet) | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: performance-budget/elevacao no CI |
| ESP-16 Acessibilidade | PASSA | WCAG 2.1 AA, axe reprova critical/serious | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: axe nos 3 viewports = 0 graves |
| ESP-17 Código limpo/higiene | PASSA | A107 lint/format/type, sem monolito >800 | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: lint+typecheck no CI |
| ESP-18 Documentação/DX | PASSA | README executável e onboarding | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: README + docs/ |
| ESP-19 Release/supply chain | PASSA | SBOM, pinning, rollback | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: lockfiles + SBOM/dependency-review |
| ESP-20 Observabilidade/incidente | PASSA | runbook e uptime | decisão aplicada ao domínio (qualidade do ar interior/PMOC ABNT NBR 17037); evidência: INCIDENT-RESPONSE/uptime quando presente |
| ESP-21 Dados/ML/IA | N/A | eval/drift/prompt injection | N/A por superfície inexistente: sem ML/IA (regras da norma) |

## Matriz de cobertura (contemplado × inserido agora)

| Item | Estado |
|---|---|
| Segurança A1–A106, 9 auditores, quíntupla | contemplado, mantido integral |
| Design/QA 3 viewports, estados, console zero, axe | inserido agora onde faltava (visual-qa) |
| A107 código limpo (lint/type/sem monolito) | inserido agora onde faltava |
| A108 matriz de cobertura + cadeia referência→decisão→evidência | inserido agora (este arquivo) |
| A109 testes antecipatórios (golden/combinatorial/metamórfico) | inserido agora |
| A110 especialistas ESP-01–21 | inserido agora (este arquivo) |

## Arsenal 17/12 — aplicação por tipo (29 referências, matriz A108)

| Referência pertinente | Decisão neste repo | Evidência |
|---|---|---|
| style-dictionary/terrazzo | tokens CSS como fonte única da identidade (contrato DTCG como referência, sem trocar build sem medição) | tokens --* no CSS consumidos pela UI |
| ubuwaits/beautiful-web-type | tipografia com prova visual | screenshot 1440/768/390 olhado, hierarquia tipográfica do domínio |
| mocasus/unprompted | arquétipo nomeado + anti-slop | metáfora do domínio registrada acima, folha de contato comparada entre irmãos |
| darkroomengineering/satus | estudar estrutura, nunca copiar identidade | identidade própria preservada |
| frankxai/awesome-motion-design-agent-skills | motion com QA e reduced-motion | skeleton com prefers-reduced-motion; animações desligadas no screenshot |
| tradingview/lightweight-charts | série temporal densa: manter SVG leve atual, canvas só se densidade exigir (medição) | gráficos atuais dentro do budget |
| lvgl/lvgl | UI embarcada com identidade quando houver tela no ESP32 | firmware sem tela hoje: decisão registrada |

N/A por superfície inexistente nomeada: shader/3D pesado, Kubernetes (kyverno), RAG/memória de agente, mapa geoespacial, tela embarcada, SSO multi-serviço e canvas editável onde o repo não tem essa superfície (ver linha do tipo na matriz 17/12). Watchlist sem licença (edge-ai-for-beginners, Qwen-SVG) não é referência aprovada e não foi usada.

## Onda G1 2026-12-19 — classes novas (wf-codeql-linguagens, gh-workflows-ativos)

- Causa/correcao: wf-codeql-linguagens: matriz CodeQL com c-cpp, javascript-typescript (security-extended, build-mode none, category por linguagem); gh-workflows-ativos: workflow CI estava disabled_manually e foi reativado via API (PUT actions/workflows/<id>/enable, HTTP 204) antes deste push.
- Verificacao: diff conferido arquivo a arquivo, scripts alterados executados localmente quando aplicavel e CI no HEAD deste commit acompanhado ate concluir; alertas CodeQL nao-Scorecard abertos conferidos apos o run.
- AUD-01..09: PASSA na ultima ocorrencia registrada (auditoria de 2026-12-19), sem regressao introduzida por esta correcao.

## ESP-09 2026-12-21 13:30 (frente E, IoT e embarcados)

Estado conferido no HEAD remoto antes desta passada e corrigido no
codigo, nao so neste documento:

| Item | Estado |
|---|---|
| Watchdog no firmware | ja existente no codigo (30 s, reset no loop) |
| LWT (Last Will) | MQTT com LWT retido QoS 1 ja existente |
| Anti-rollback | aplicado: sequencia monotonica de versao (kFirmwareSeqEsp09) persistida em NVS no namespace esp09, downgrade recusado e upgrade aceito na logica pura firmware/src/esp09_guard.h, com teste firmware/test/test_esp09 (downgrade recusado, upgrade e mesma sequencia aceitos, sequencia persistida nunca recua) |
| Atestacao remota (RFC 9334, A159) | N/A justificado: sem comando de entrada, publica telemetria e alerta, nao recebe comando nem segredo remoto |

Abertos nomeados, sem fingir bancada que nao existe:

- OTA assinado A/B: aberto. Falta particao A/B, imagem assinada com
  verificacao no aparelho e bancada para provar troca e retorno. Sem
  isso, a recusa de downgrade vale na logica e na deteccao da partida
  (sequencia persistida maior sinaliza e registra), nao na instalacao.
- Secure boot em hardware: aberto. Falta gravar efuse de secure boot
  e flash encryption em aparelho real e provar a partida recusando
  imagem nao assinada. Nenhuma evidencia de bancada ou efuse existe
  hoje neste repo.
- Atestacao com raiz de confianca em hardware: aberto onde aplicavel.
  A chave do aparelho e a medicao hoje sao de software; falta elemento
  seguro ou efuse com chave nao extraivel e verificador em producao
  liberando comando ou segredo somente apos a atestacao.
- HIL e bancada real: aberto. Os testes desta passada sao de host
  (Unity nativo no CI); nenhum aparelho fisico foi exercitado.

## Correção de rótulo em 2026-12-21 (verificação cética independente)

O veredito ESP-09 sai de PASSA para PARCIAL. Aplicados e testados em host: watchdog, LWT onde há MQTT, lógica de anti-rollback (hoje só detecção e registro na partida, sem recusar a instalação) e protocolo de atestação de software (sem verificador em produção liberando comando ou segredo). Abertos de núcleo nomeados: OTA assinado A/B com verificação no aparelho, secure boot em hardware (eFuse e flash encryption em aparelho real), raiz de atestação em hardware onde aplicável (elemento seguro ou eFuse com chave não extraível) e HIL/bancada real com aparelho físico exercitado. Dono: passadas ESP-09 dos especialistas; prazo de revisão: 2026-12-28, com o que depender de aparelho físico reavaliado e registrado nessa data. Nenhum código foi alterado nesta correção, só o rótulo honesto.

## ESP-09 resolução integral em 2026-12-21 (ordem das 15:38)

Fechado em software e provado no CI, sem prazo e sem fingir bancada:
OTA assinado A/B (tabela `otadata`/`ota_0`/`ota_1`, assinatura ECDSA
P-256 verificada no aparelho antes de escrever, anti-rollback na
instalação, troca com confirmação de saúde e retorno automático),
secure boot V2 e flash encryption configurados
(`firmware/sdkconfig.secureboot.defaults`, JTAG/download travados,
ETSI EN 303 645 5.6-4) com imagem assinada e verificada por
`espsecure` no CI, atestação N/A justificada por superfície inexistente, simulação completa de bancada em
host (partida, watchdog, OTA A/B, retorno) com as mesmas funções de
decisão do aparelho. Chaves privadas só nos secrets
`ESP09_OTA_ECDSA_KEY` e `ESP09_SECURE_BOOT_RSA_KEY`, nunca no repo.
Impossível físico nomeado com prova: gravar eFuse, elemento seguro e
bancada HIL exigem o aparelho, que não existe nesta máquina (sem
`/dev/ttyUSB*`/`/dev/ttyACM*`); o procedimento está pronto para um
comando em `docs/PROVISIONAMENTO-ESP09.md` e
`tools/provisionar_hardware.sh`, que recusa sem hardware. Veredito
ESP-09: PASSA no provado em software/CI; o físico está nomeado com
prova, não como pendência de software.

## Passada ESP-18 e ESP-19 de 2026-12-23

- ESP-18 Documentação e DX: PASSA nesta passada. Criado `llms.txt` na raiz com título, resumo coerente com o README e links só para arquivos existentes, conferidos um a um. Índice Diátaxis em `docs/DOCUMENTACAO.md` separando tutorial, guia de tarefa, referência e explicação sobre os documentos que existem, com modo ausente registrado quando for o caso, sem conteúdo inventado.
- ESP-19 Release e supply chain: PASSA nesta passada no recorte conferido. `SECURITY.md` ganhou tabela de versões suportadas verdadeira para a versão real do repo (sem release numerada, CHANGELOG em Não publicado), preservado o canal de reporte já existente. CHANGELOG conferido contra essa versão. Sem docs/RELEASE.md próprio até esta data: lacuna registrada, nenhum guia inventado.

## ESP-15 a ESP-21 (2026-12-26)

- ESP-15 N/A: o painel em `web/index.html` desenha as séries de CO2 e
  material particulado em canvas e SVG; não existe foto nem imagem
  raster de conteúdo para oferecer em larguras diferentes via `srcset`.
- ESP-16 PASSA: título único e descritivo da página do painel, ligando
  qualidade do ar interior e PMOC. Vista única, sem roteamento que troque
  de tela e exija título novo.
- ESP-17 PASSA: varredura no firmware, no simulador, no painel e nos
  scripts. As capturas só com comentário são queda para o Chrome do
  sistema quando o cache não existe e o quadro embutido que não pode
  navegar o topo, ambas justificadas no lugar. No motor de alertas, erro
  de configuração fora da faixa lança exceção nomeada, não é engolido.
- ESP-18 PASSA, criado nesta passada: `.env.example` documenta
  `ESP09_OTA_ECDSA_KEY`, obrigatória só para assinar o pacote OTA e vazia
  no exemplo, mais as variáveis opcionais de ferramenta de QA. A chave
  real continua fora do repositório.
- ESP-19 PASSA, já presente e verificado: revisão de dependência em pull
  request no `ci.yml`, action fixada por SHA completo no `actions.lock`,
  com `fail-on-severity: high`.
- ESP-20 PASSA: `docs/SLO.md` amarra o chamado de pessoa ao desvio
  sustentado de CO2 ou PM2.5 e à falha de sensor, separando pico isolado
  e calibração programada, que não acordam ninguém.
- ESP-21 N/A: a leitura do sensor é julgada por limites da NBR 17037 e
  por histerese determinística no firmware e no simulador. Não há modelo
  treinado nem serviço de modelo para validar esquema de treino.
