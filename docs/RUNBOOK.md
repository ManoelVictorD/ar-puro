# Runbook de operação: Ar Puro

Procedimento de operação derivado do README, dos workflows em
`.github/workflows/` e de `docs/ROLLBACK.md` e `docs/SLO.md` deste
repositório. Sem endpoint, contato ou etapa inventados: o que não
existe aqui não está neste roteiro.

## Escopo

Qualidade do ar interior julgada pela ABNT NBR 17037:2023, com relatório de acompanhamento do PMOC. A demonstração pública roda sem hardware; o firmware publica por MQTT e o simulador cobre o núcleo sem sensor físico.

## Subida local

- Demonstração web: `cd web`, `npm ci` e `npm run dev` (Vite em
  `http://localhost:5173`); `npm run build` gera o build em `web/dist`
  e `npm run preview` serve esse build na porta 4173.
- Núcleo e simulador: `cd simulator`, `npm ci`, `npm test` e
  `npm run typecheck`, conforme o README.

## Publicação

- Push na `main` dispara `.github/workflows/pages.yml` (Deploy GitHub
  Pages), que publica a demonstração em
  https://manoelvictord.github.io/ar-puro/ .
- Release sai por tag, pelo workflow `release.yml`; não há deploy
  manual fora desses workflows.

## Saúde e verificação

- `uptime.yml` roda de hora em hora e confere a demonstração e o
  `.well-known/security.txt` publicados; falha abre alerta e só fecha
  com recuperação verificada, conforme `docs/SLO.md`.
- Antes de publicar: `npm test` e `npm run typecheck` no simulador,
  build da web e console limpo na demonstração.

## Incidente

- Demonstração fora do ar: confira a última execução de `pages.yml` e de `uptime.yml` na aba Actions antes de mexer em código.
- Registre o que foi observado, o commit em produção e o horário
  antes de corrigir; correção entra pelo fluxo normal, com CI verde,
  nunca por edição direta no artefato publicado.
- Vulnerabilidade ou segredo exposto nunca vai para issue pública:
  siga o canal privado de `SECURITY.md` e o roteiro de
  `INCIDENT-RESPONSE.md` quando ele existir na raiz.

## Rollback

- Identifique a última release ou tag boa em GitHub Releases.
- Restaure o artefato dela (no Pages, redeploy do commit da tag; em
  serviço ou binário, a imagem ou o instalador da release), sem tocar
  dado do usuário, conforme `docs/ROLLBACK.md`.
- Verifique depois da restauração: página ou serviço abrindo, console
  limpo e suíte verde no commit restaurado.
- Registre causa e correção no `CHANGELOG.md` antes de nova release.

## Contatos e papéis

- Mantenedor: conta `ManoelVictorD` no GitHub, dona deste repositório.
- Dúvida de uso e bug: templates de issue do repositório, sem dado
  pessoal nem segredo, conforme `SUPPORT.md`.
- Segurança: somente o relato privado descrito em `SECURITY.md`.
- Não há plantão, telefone nem e-mail de suporte publicados neste
  repositório; não prometa prazo de resposta que não esteja em
  `SUPPORT.md` ou `docs/SLO.md`.
