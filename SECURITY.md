# Política de Segurança — ar-puro

## Versões suportadas

| Versão | Suporte |
|---|---|
| `main` (sem release numerada; CHANGELOG em Não publicado) | Sim, correções de segurança |
| cópias antigas fora da `main` | Não |


## Como reportar uma vulnerabilidade

**Não abra uma issue pública** com detalhes da falha. Envie um e-mail
para **victorduarterabelo@gmail.com** com o assunto
`[ar-puro] Relatório de vulnerabilidade`, descrevendo:

1. O que você encontrou e onde (arquivo/linha, URL, cenário).
2. Como reproduzir (passo a passo).
3. O impacto que você avalia (o que um atacante conseguiria fazer).

**Prazo de resposta:** confirmação em até **5 dias úteis**; correção de
falha crítica em até **30 dias** (ou registro público do plano, se a
correção exigir mudança de hardware). Você será creditado no
`CHANGELOG` (se quiser) após a correção.

Você também pode usar o **reporte privado de vulnerabilidades** do
GitHub (aba Security → Report a vulnerability) — o canal preferido,
porque já abre o fluxo privado de correção.

## O que este projeto faz com dados

- **Nenhum dado pessoal é coletado.** O painel é 100% local: nenhum
  dado sai do seu navegador, não há conta, cookie, analytics nem
  requisição externa.
- **Telemetria do firmware:** só o nome do ambiente (ex.: "Sala 204"),
  CO₂, temperatura, umidade, PM2,5, PM10 e veredito — via MQTT local.
  Nunca nome de pessoa, nunca localização, nunca credencial.
- **WhatsApp (opcional):** só o texto do alerta, para o gateway
  configurado por você. O texto nunca vai para o log serial.
- **Credenciais:** Wi-Fi, MQTT e o gateway do WhatsApp vivem em
  `firmware/src/secrets.h` — arquivo local, nunca commitado (está no
  `.gitignore`). O repositório só tem o `secrets.h.example`.

## O que este projeto NÃO faz

- Não é análise laboratorial do ar e não substitui o responsável
  técnico do PMOC (Lei 13.589/2018) nem a coleta semestral de
  fungos/bactérias.
- Não armazena dado de pagamento, documento ou localização.
- Não tem back-end, banco de dados, login nem sessão.

## Plano de resposta a incidente (A26)

Se uma vulnerabilidade ou incidente for encontrado:

1. **Quem age:** o mantenedor (Manoel Victor Duarte) — e quem reportou,
   se quiser acompanhar.
2. **Conter:** revogar o segredo exposto (se houver), bloquear o acesso
   afetado e, se o problema for no firmware publicado, orientar a
   atualização (novo `pio run -t upload`).
3. **Prazo:** falha crítica em até 24 h para a contenção; correção em
   até 30 dias.
4. **Comunicar:** quem usa o projeto é avisado pelo `CHANGELOG` e, se
   houver dado de usuário afetado (não há, por desenho), pelos canais
   do repositório.
5. **Registrar:** post-mortem curto no `THREAT-MODEL.md` (o que
   aconteceu, o que mudou) e novo item na baseline, se aplicável.

## Segurança do repositório

- CI bloqueante: Gitleaks (histórico completo), TruffleHog `--verify`,
  Trivy, Semgrep + SARIF, `npm audit`, Socket.dev, ZAP DAST, OSSF
  Scorecard, verificação do `actions.lock`, Zizmor.
- Dependabot alerts + security updates, secret scanning + push
  protection, reporte privado de vulnerabilidades.
- Branch `main` protegida por status checks do CI, sem exigência de PR.
- Site publicado: `https://manoelvictord.github.io/ar-puro/` com
  `/.well-known/security.txt` (RFC 9116).
