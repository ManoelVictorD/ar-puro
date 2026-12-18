# Modelo de Ameaças — ar-puro

> Método: ativos → atores → ataques → controles. Cada controle cita o
> item da baseline de segurança do mantenedor. "N/A" sempre traz o
> motivo — registrar N/A não é deixar de aplicar.

## 1. Ativos ("joias da coroa")

| Ativo | Onde vive | Impacto se comprometido |
|---|---|---|
| Credenciais do firmware (Wi-Fi, MQTT, gateway WhatsApp) | `firmware/src/secrets.h` (local, nunca commitado) | Acesso à rede do prédio + envio de alerta falso |
| Integridade da medição e do veredito | `simulator/src/standards.ts` + `firmware/src/air.cpp` | Relatório do PMOC falso: ambiente fora da norma dado como conforme |
| Telemetria (CO₂, temperatura, umidade, partículas por ambiente) | MQTT local + painel (navegador) | Perfil de ocupação do ambiente (quando há gente) |
| Repositório + CI | GitHub | Código adulterado vira firmware/painel adulterado |

## 2. Atores e ataques

| Ator | Ataque | Controle |
|---|---|---|
| Curioso com acesso ao repo | Ler `secrets.h` no histórico | Não existe no repo (`.gitignore` + Gitleaks histórico completo + TruffleHog `--verify` + push protection) — A1/A42/A5 |
| Atacante na rede do prédio | Farejar MQTT e inferir ocupação | Padrão seguro ESP-09 (18/12/2026): MQTT só TLS 8883 com CA fixada + credencial por dispositivo, fail-closed sem CA/credencial; texto claro 1883 só na bancada local explícita, sem credencial e sem comando; telemetria sem dado pessoal (só nome do ambiente) |
| Atacante na rede do prédio | Publicar telemetria falsa (sem auth no broker) | Credencial MQTT por dispositivo obrigatória no modo TLS (decisão pura `MqttTransportDecision` em `mqtt_guard.h`, testada); ACL por ambiente no broker continua recomendada (ver `secrets.h.example`) |
| Responsável mal-intencionado | Adulterar a referência de CO₂ externo para "passar" no relatório | A referência é configuração declarada no relatório e no firmware; a fiscalização pode medir o externo na captação e conferir o delta — o relatório registra a base de cálculo |
| Sensor morto/derivado | Medição falsa de conformidade | Fail-closed: sem leitura válida, estado FALHA e alerta imediato; calibração semestral no calendário do PMOC; % de falha registrado no relatório, nunca escondido — A10 |
| Visitante do site | XSS via cenário/controles editáveis | Tudo por `textContent` (nunca `innerHTML` com dado variável); CSP restritiva; sem `eval`, sem dependência externa — A7/A10 |
| Visitante do site | Clickjacking (site em iframe) | Frame-buster em JS (Pages não permite header) — A7/A39 |
| Supply-chain | Dependência maliciosa ou vulnerável | `npm audit` bloqueante, checagem A36 de versões comprometidas, Socket.dev, lockfiles versionados, Actions por SHA + `actions.lock` + Zizmor — A2/A17/A34/A36/A47 |
| Contribuidor | PR com dependência vulnerável | Dependency review bloqueante (HIGH/CRITICAL) — A16 |

## 3. O que é N/A (com motivo)

| Item | Motivo |
|---|---|
| B1–B32 (back-end, auth, RLS, LGPD de dados de usuário, pagamentos, Supabase) | Não há back-end, conta, banco de dados nem pagamento. O painel é 100% local; o firmware só publica telemetria sem dado pessoal. |
| A20 (timeout/payload de servidor) | Sem servidor próprio (site estático + firmware local). |
| A24 (Docker) | Não há container. |
| A27 (DNSSEC/CAA/SPF/DKIM/DMARC) | O site usa o subdomínio `manoelvictord.github.io` (sem domínio próprio). |
| A29 (PWA/service worker) | Não há service worker — o site é estático, sem cache de dado. |
| A31/A37 (Supabase/RLS) | Não há Supabase nem migrations. |
| A33 (descompactação segura) | O código não extrai arquivos. |
| A35 (contas de bot) | Nenhum bot/App com escrita neste repo. |
| A38 (ferramentas de acesso remoto) | Estação de trabalho — sem ferramenta de acesso remoto instalada nesta VM. |
| A40 (contas do operador) | Conta do operador — fora do escopo do repo. |
| A41 (SO/bibliotecas do sistema) | Estação/VM — sem aplicação automática (registrado na varredura 10/12; atualização pendente, sem ordem explícita). |
| A48 (modelos de ML) | Não há modelo de ML. |
| A49 (canary tokens) | PLANTADA 12/12/2026: https://canarytokens.com/feedback/tags/terms/uzyc8ewyzrpkzxhxuq5lvyovs/post.jsp — alerta para victorduarterabelo@gmail.com (tipo URL, nunca credencial) |
| A25 (SBOM) | PASSA: o CI gera SBOM CycloneDX (`npm sbom`) como artefato. Build reproduzível: não há artefato de release publicado (o firmware é compilado localmente por quem instala). |

## 4. Baseline item a item (verificação 12/12/2026)

| Item | Status | Evidência |
|---|---|---|
| A1 Gitleaks bloqueante | PASSA | Job `gitleaks` no CI, `fetch-depth: 0`; sem segredo no código |
| A2 Auditoria de dependências | PASSA | `npm audit --audit-level=high` (web + simulador); Trivy fs CRITICAL/HIGH bloqueante |
| A3 SAST bloqueante | PASSA | Semgrep `--config auto --severity ERROR --error` + SARIF |
| A4 Dependabot alerts + security updates | PASSA | `dependabot.yml` (npm web/simulator + github-actions); habilitado na API após o push |
| A5 Secret scanning + push protection | PASSA | Habilitado na API após o push (verificado por `GET /repos/...`) |
| A6 HTTPS em tudo | PASSA | Nenhum `http://` fora localhost no código |
| A7 Security headers / CSP + SRI | PASSA | CSP via meta (sem diretiva só-de-header); zero dependências externas (nada para SRI); frame-buster |
| A8 Erro sem vazar informação | PASSA | Sem back-end; erros do painel são mensagens genéricas de validação |
| A9 Validação de entrada | PASSA | Configuração do ambiente, ocupação, datas e inventário validados; testes com entrada inválida |
| A10 Resiliência a dado ruim | PASSA | Leitura inválida vira FALHA (nunca conformidade); testes + fuzz |
| A11 Logs sem dados sensíveis | PASSA | Sem log de credencial; o texto do WhatsApp nunca vai para o log serial |
| A12 CI verde no main | PASSA | Verificado após o push (runs do workflow CI) |
| A13 README + SECURITY.md | PASSA | Ambos na raiz; SECURITY.md com canal de reporte |
| A14 Dependências atualizadas | PASSA | Node 24.24.0 (patch 09/12/2026); deps atuais; sem EOL |
| A15 Branch protection (só status checks) | PASSA | Ativada via API após o push; sem exigência de PR; `enforce_admins=false` |
| A16 Dependency review em PRs | PASSA | Job no CI, `fail-on-severity: high` |
| A17 Actions fixadas por SHA | PASSA | Todas as Actions por SHA; lockfile verificado |
| A18 OSSF Scorecard | PASSA | Workflow `scorecard.yml` |
| A19 SARIF + CodeQL estendido | PASSA | Semgrep e Trivy enviam SARIF ao code scanning |
| A21 Teste adversário com IA | PASSA | Vetores tentados antes do push: leituras NaN/Infinity/absurdas, ocupação negativa, volume negativo, datas inválidas, inventário inválido, quadro PMS corrompido — todos rejeitados sem quebrar (testes + fuzz). Nenhum vetor burlado. |
| A22 Resiliência e previsibilidade | PASSA | Fail-closed em classificação e alertas; configuração inválida do motor de alertas cai para padrão seguro; setup reproduzível (`pio` via venv, `npm ci`) |
| A23 Permissões mínimas do CI | PASSA | `contents: read` no topo; `write` só onde precisa (Trivy/Semgrep `security-events`, Pages) |
| A25 SBOM + proveniência | PASSA | Job `sbom` (CycloneDX, artefato 90 dias) |
| A26 Plano de resposta a incidente | PASSA | Em `SECURITY.md` (quem, conter, prazo, comunicar, registrar) |
| A28 Monitoramento e alerta | PASSA | Alertas do GitHub + ZAP semanal + Scorecard semanal |
| A30 OWASP Top 10:2025 + API 2023 | PASSA | Mapa abaixo |
| A32 Runtime com patch vigente | PASSA | Node 24.24.0 no CI e nos `engines`; Python 3.12 no CI |
| A34 CI sem texto não confiável + lockfile | PASSA | Sem `pull_request_target`; sem interpolação de evento em `run:`; `actions.lock` + verify; `persist-credentials: false` em todos os checkouts; zizmor |
| A36 Pacotes maliciosos | PASSA | Checagem de versões comprometidas no CI; Dependabot alerts; `npm ci` com lockfile |
| A39 Console silencioso | PASSA | 0 mensagens, leitura real no Chromium headless (local + CI) |
| A42 TruffleHog `--verify` | PASSA | Workflow `secret-scan.yml` (push/PR + semanal) |
| A43 ZAP DAST | PASSA | Workflow `zap.yml` (push + semanal), gate só em HIGH |
| A44 Private vulnerability reporting | PASSA | Habilitado na API após o push (PUT dedicado) |
| A45 Pre-commit | PASSA | `.pre-commit-config.yaml` (Gitleaks) |
| A46 Fuzzing | PASSA | `fuzz.test.ts` (classificação, alertas, física, conformidade — 1.500+ entradas hostis determinísticas) |
| A47 Socket.dev | PASSA | Workflow `socket.yml` (firewall-free) |
| A49 Canary tokens | PLANTADA 12/12/2026 | URL no README — https://canarytokens.com/feedback/tags/terms/uzyc8ewyzrpkzxhxuq5lvyovs/post.jsp |
| A50 security.txt | PASSA | `web/public/.well-known/security.txt` (vai para o `dist/`) |
| A51 Config do Gitleaks não anula detecção | PASSA | `.gitleaks.toml` com `[extend] useDefault = true` + passo de validação no CI (trava) |

## 5. Mapa OWASP (A30)

| Achado/risco | OWASP Top 10:2025 |
|---|---|
| Segredo no firmware commitado | A02 Security Misconfiguration, A03 Supply Chain |
| Dependência vulnerável/maliciosa | A03 Software Supply Chain Failures |
| XSS via dado editável no painel | A05 Injection |
| Clickjacking do painel | A02 Security Misconfiguration |
| Erro que vaza detalhe interno | A10 Mishandling of Exceptional Conditions |
| Falha do sensor tratada como "conforme" | A10 (fail-closed: falha vira FALHA, nunca liberação) |
| Log com credencial | A09 Security Logging and Alerting Failures |
| MQTT em texto claro | A04 Cryptographic Failures (recusado no boot; só bancada local explícita sem credencial/comando) |

Nenhum caminho falha aberto (A10): erro em validação, em medição ou em
classificação resulta em negação/rejeição — nunca em liberação.

## 6. Riscos residuais aceitos (com plano)

1. **Bancada MQTT em texto claro (opt-in).** O padrão é TLS 8883 com CA
   + credencial (ESP-09, 18/12/2026). Quem ligar
   `MQTT_BENCH_PLAINTEXT_LOCAL=1` para teste local expõe a telemetria em
   claro na LAN — por isso o modo exige broker local, proíbe credencial
   real e comando, e nunca deve ir para instalação. Webhook https exige
   `WEBHOOK_CA_CERT`; http só para gateway na LAN.
2. **Sensor de baixo custo com erro declarado.** SCD41 ±(40 ppm + 5%) e
   PMS5003 ±10 µg/m³ servem para controle contínuo e alerta, não para
   substituir a análise laboratorial do PMOC. Plano: calibração
   semestral registrada no calendário do plano.
3. **Referência de CO₂ externo configurada, não medida.** O delta da
   norma depende do externo real. Plano: segundo sensor na captação de
   ar em instalação definitiva; até lá, medir o externo periodicamente
   e ajustar `OUTDOOR_CO2_PPM`.
4. **Sem persistência no ESP32.** O histórico vive no painel/broker;
   reiniciar o ESP32 não apaga o relatório, mas o intervalo sem
   telemetria aparece como falha de medição — registrado, não escondido.

## Auditoria 12/12 — passadas 3/4

- Alerta (simulador e firmware): tempo sem observação não é creditado —
  gap maior que 2× o intervalo nominal zera sustentação/limpeza e
  relógio não-monotônico é ignorado.
- Relatório PMOC: todo texto livre escapado para Markdown/HTML; datas
  validadas ida-e-volta, sem futuro nem duplicidade; conformidade
  ponderada por tempo e média de 24 h só com cobertura >= 75% declarada.
- Firmware: `classify*` com NaN é falha; saturação é não-conformidade;
  PMS rejeita byte de erro e valores impossíveis e ressincroniza em
  quadro sobreposto; JSON com escape e `null` em falha; rede com
  backoff e timeouts, sem bloquear a medição.

## Cobertura por catálogo de ameaças (A57–A64) — 13/12/2026

Fechamento da auditoria integral: cobertura declarada **por catálogo e por
superfície**, nunca absoluta. Catálogos: OWASP Top10 2025/ASVS 5/API 2023/
LLM+Agentic 2026/MCP, MITRE ATT&CK/ATLAS, CWE Top25 2025, NIST CSF2/SSDF/
AI RMF, CIS v8.1, CISA KEV, STRIDE/LINDDUN, SLSA v1.2, LGPD/ANPD.
Superfície deste repo: iot, web.
Nível ASVS (A58): L1 aplicável (estático/sem login). Achado mapeia ASVS+OWASP+CWE.
Evidência automatizada presente: Gitleaks+TruffleHog `--results=verified,unknown` (action injeta `--fail`; repetir a flag quebra o CLI — provado em log 13/12); SBOM CycloneDX em CI; ZAP baseline agendado; fuzz em CI; uptime horário Pages (A28); console silencioso A39 em CI.
KEV∩inventário (A60): catálogo CISA KEV 2026.12.11 (11/12/2026) × alertas
Dependabot abertos = **0 matches** em 13/12/2026 (alertas abertos: 0).
SLSA (A61): sem release pública binária: N/A registrado (A61); SBOM em CI cobre o inventário. LLM/agente (A59): sem LLM/agente/MCP neste repo: linhas 14–17/36–37 N/A por superfície (A59).
Humano (A63): callback em número conhecido + dupla aprovação para mudança
sensível; voz/vídeo/rosto não autenticam. Resposta (A64): plano em
`INCIDENT-RESPONSE.md`; tabletop simulado registrado em 13/12/2026,
próximo trimestral até 2027-03-13; restore drill onde houver dados
persistentes (ver exceções/gatilhos neste documento, se houver).
Toda vulnerabilidade, ainda que improvável, entra na matriz ou é N/A por
superfície inexistente — probabilidade baixa nunca exclui ameaça.

| # | Ameaça (catálogo) | Aplicação | Prevenção/detecção/teste/evidência ou motivo do N/A |
|---|---|---|---|
| 1 | Broken Access Control/IDOR/BOLA | N/A | superfície inexistente neste repo (auth/backend) — nunca por improbabilidade |
| 2 | Misconfiguration/headers/CSP | aplicável | controles da baseline + evidência em CI (ver acima) |
| 3 | Supply chain/pacote malicioso | aplicável | controles da baseline + evidência em CI (ver acima) |
| 4 | Injection | N/A | superfície inexistente neste repo (backend/ia/mcp) — nunca por improbabilidade |
| 5 | XSS | aplicável | controles da baseline + evidência em CI (ver acima) |
| 6 | SSRF | N/A | superfície inexistente neste repo (backend/mcp) — nunca por improbabilidade |
| 7 | Auth quebrada/credential stuffing | N/A | superfície inexistente neste repo (auth) — nunca por improbabilidade |
| 8 | Phishing/deepfake IA (humano) | aplicável | controles da baseline + evidência em CI (ver acima) |
| 9 | Segredo vazado | aplicável | controles da baseline + evidência em CI (ver acima) |
| 10 | Crypto fraca/JWT | N/A | superfície inexistente neste repo (auth/backend) — nunca por improbabilidade |
| 11 | Desserialização/upload/path traversal | N/A | superfície inexistente neste repo (backend/desktop/mcp) — nunca por improbabilidade |
| 12 | XXE/zip-slip | N/A | superfície inexistente neste repo (backend/desktop) — nunca por improbabilidade |
| 13 | Rate limit/custo/DoS | N/A | superfície inexistente neste repo (backend/ia/mcp) — nunca por improbabilidade |
| 14 | Prompt injection | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 15 | Excessive agency/tool misuse MCP | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 16 | Tool poisoning/memória/RAG | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 17 | Vazamento prompt/PII em LLM | N/A | superfície inexistente neste repo (ia/mcp) — nunca por improbabilidade |
| 18 | Modelo ML malicioso/pickle | N/A | superfície inexistente neste repo (ia/ml) — nunca por improbabilidade |
| 19 | CI/CD poisoning/PPE | aplicável | controles da baseline + evidência em CI (ver acima) |
| 20 | Conta bot/GitHub roubada | aplicável | controles da baseline + evidência em CI (ver acima) |
| 21 | KEV sem patch | aplicável | controles da baseline + evidência em CI (ver acima) |
| 22 | Container/K8s privilegiado | N/A | superfície inexistente neste repo (docker/k8s) — nunca por improbabilidade |
| 23 | Cloud IAM/rede exposta | N/A | superfície inexistente neste repo (cloud/k8s) — nunca por improbabilidade |
| 24 | IoT credencial/OTA/debug | aplicável | controles da baseline + evidência em CI (ver acima) |
| 25 | Mobile storage/pinning | N/A | superfície inexistente neste repo (mobile) — nunca por improbabilidade |
| 26 | Desktop auto-update/segredo binário | N/A | superfície inexistente neste repo (desktop) — nunca por improbabilidade |
| 27 | Insider/offboarding | aplicável | controles da baseline + evidência em CI (ver acima) |
| 28 | Físico: tela/dispositivo | aplicável | controles da baseline + evidência em CI (ver acima) |
| 29 | Privacidade/LGPD/RIPD | N/A | superfície inexistente neste repo (auth/backend/dados) — nunca por improbabilidade |
| 30 | Webhook replay/pagamento | N/A | superfície inexistente neste repo (pagamento) — nunca por improbabilidade |
| 31 | Race/TOCTOU | N/A | superfície inexistente neste repo (auth/backend) — nunca por improbabilidade |
| 32 | DNS takeover/email spoof | aplicável | controles da baseline + evidência em CI (ver acima) |
| 33 | Localhost/dev server exposto | aplicável | controles da baseline + evidência em CI (ver acima) |
| 34 | Extensão editor/navegador maliciosa | aplicável | controles da baseline + evidência em CI (ver acima) |
| 35 | Malware que chama LLM/agente atacante | aplicável | controles da baseline + evidência em CI (ver acima) |
| 36 | Data poisoning/backdoor | N/A | superfície inexistente neste repo (ia/ml) — nunca por improbabilidade |
| 37 | Roubo de modelo/inferência | N/A | superfície inexistente neste repo (ia) — nunca por improbabilidade |
| 38 | Backup/ransomware/restore | N/A | superfície inexistente neste repo (backend/dados) — nunca por improbabilidade |
| 39 | Log forjado/ausente | N/A | superfície inexistente neste repo (auth/backend) — nunca por improbabilidade |
| 40 | Licença/acessibilidade/performance | aplicável | controles da baseline + evidência em CI (ver acima) |

## Risco mDNS (15/12/2026)

Host `.local` (mDNS) só conta como LAN para a bancada explícita em texto claro e para o webhook http local — no modo padrão o MQTT é TLS 8883 com CA, então outro aparelho reivindicar o nome não recebe credencial nem telemetria (o handshake falha). Risco residual da bancada registrado; mitigação preferencial é broker/webhook por IP privado literal. GAP de restrição a IP literal — dono Pôti, prazo 2026-12-21.
