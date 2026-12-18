# Contrato da API/MCP — Ar Puro

Rotas/ferramentas detectadas no código: `/coverage`, `/dist`.

Regras do contrato (ESP-05): validação na borda, erro genérico sem
vazar interno, autenticação/autorização fail-closed onde há escrita,
rate limit e timeout em chamada externa, idempotência em escrita
repetível, request-id e log JSON sem PII, `/health` para liveness.
Mudança incompatível sobe a versão maior (SemVer) e entra no CHANGELOG.
Carga: `tests/carga.k6.js` (p95 < 500ms) quando há serviço HTTP.
