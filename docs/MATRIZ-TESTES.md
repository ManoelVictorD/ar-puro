# Matriz de camadas de testes — ar-puro (baseline A65, regra 36)

Auditoria quíntupla 14/12/2026. Todas as camadas da matriz canônica
(`matriz-camadas-testes.md`) consideradas: evidência automatizada, ou N/A
justificado por superfície inexistente (nunca por improbabilidade), ou GAP
nomeado com dono e prazo. Camada com GAP não é conformidade declarada.

| Camada | Estado | Evidência / motivo do N/A / GAP |
|---|---|---|
| Unidade | evidência | suíte em firmware/test/test_air/test_air.cpp (+11 arquivos) rodando no CI |
| Componente | evidência | testes de componente/módulo na suíte do CI |
| Integração | evidência | testes de integração/fluxo na suíte do CI |
| Contrato/API | N/A | sem API pública nem servidor MCP |
| Sistema | evidência | fluxo completo exercitado pela suíte + demo publicada |
| E2E/UI | evidência | navegador real no CI (console silencioso A39/E2E) |
| Acessibilidade | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Visual/regressão | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Performance | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Carga | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Estresse | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Soak | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Spike | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Segurança SAST | evidência | CodeQL/Semgrep bloqueante no CI (A3/A19) |
| Segurança DAST | evidência | OWASP ZAP baseline no CI (A43) |
| Segurança IAST | N/A | sem runtime instrumentável em produção (sem servidor hospedado próprio) |
| SCA | evidência | SCA + Dependabot + SBOM no CI (A2/A25) |
| Secret scan | evidência | Gitleaks + TruffleHog bloqueantes (A1/A42/A51) |
| Fuzz | evidência | fuzz de parsers/entradas no CI (A46) |
| Pentest | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Mutação | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Property-based | evidência | property-based na suíte |
| Snapshot | evidência | snapshots revisados na suíte |
| Compatibilidade | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Dispositivo | evidência | bancada/Unity do firmware |
| Responsivo | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Offline/PWA | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Migração/dados | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Backup/restore | GAP | GAP nomeado (auditoria quíntupla 15/12/2026: evidência declarada sem artefato/teste localizável) — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Caos/resiliência | evidência | timeout/retry/fail-closed testados (A10/A22) |
| Observabilidade | evidência | uptime/health/log sem PII (A11/A28) |
| Aceitação/UAT | evidência | critérios e demo no README; revisão do Manoel pós-publicação |
| Regressão | evidência | suíte completa a cada push/PR no CI |
| Smoke/sanidade | evidência | uptime/smoke pós-deploy (A28) |
| Exploratório | evidência | sessão exploratória da auditoria quíntupla 14/12/2026 (frentes 1–5, cético A54) |
| i18n | GAP | aplicável sem evidência automatizada — dono Pôti, prazo 2026-12-21, re-verificação na auditoria seguinte (regra 23) |
| Usabilidade | evidência | interface demo testável (regra 20) |
| Conformidade LGPD | evidência | THREAT-MODEL + minimização (B7/catálogo linha 29) |
| Firmware/HIL | evidência | build de firmware + testes Unity no CI |

GAPs abertos nesta data: Acessibilidade, Pentest, Mutação, Responsivo, Offline/PWA, i18n.

Correção A65 (auditoria quíntupla 15/12/2026): rebaixadas de evidência/N/A para GAP nomeado (dono Pôti, prazo 2026-12-21) por falta de artefato localizável: Visual/regressão, Performance, Carga, Estresse, Soak, Spike, Compatibilidade, Migração/dados, Backup/restore. GAP não é conformidade.

## Elevação onda 12 — piso v2.28 não-visual (16/12/2026)

Sem tocar interface/design (frente de design serializa por repo; HEAD
remoto relido antes do push). Ferramenta real, ratchet medido:

- Coverage com threshold bloqueante no CI (`npm run test:coverage`,
  @vitest/coverage-v8): medido linhas 98,78 / funções 100 / branches 91,82 / statements 97,95;
  thresholds {'lines': 95, 'functions': 95, 'branches': 88, 'statements': 94} (ratchet; meta linhas/funções ≥90,
  branches ≥85, subir a cada passada).
- Mutação dirigida (`scripts/mutation-check.mjs`, workflow semanal
  `mutacao.yml`, actions por SHA + actions.lock): 3 mutantes nomeados
  nos módulos críticos, break 100% — mortos localmente 3/3.
- Performance budget (`scripts/perf-budget.mjs` no CI): medido
  140000 bytes, budget 161000 bytes (+15% ratchet).
- Frescor: frescor com mecanismo (`scripts/check-frescor.mjs` + workflow semanal `frescor-dados.yml`, validade registrada em `scripts/frescor-dados.json`).
- innerHTML seguro + monolito ≤800: guarda executável na suíte
  (`simulator/src/elevacao-guard.test.ts`), zero atribuição dinâmica.
- Axe/regressão visual/design: fora desta onda não-visual (frente de
  design), sem declarar conformidade visual aqui.
- Snapshot local sincronizado com o HEAD final (clone com .git em
  ~/workspace/github-repos/ar-puro, HEAD conferido = remoto).
