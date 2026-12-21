// ESP-09 (2026-12-21): anti-rollback de versao e, onde ha comando ou
// segredo remoto, atestacao remota desafio-resposta (IETF RFC 9334,
// RATS). Logica pura e testavel em host, sem Arduino e sem rede.
//
// Anti-rollback: a sequencia de versao do firmware e monotonica e
// persistida em NVS pelo main.cpp. Imagem com sequencia menor que a
// persistida e downgrade e e recusada; upgrade e reinstalacao da
// mesma sequencia sao aceitos. A recusa completa na instalacao exige
// OTA assinado A/B e secure boot em hardware, que nao existem neste
// aparelho hoje: o aberto nomeado esta em docs/ESPECIALISTAS.md.
//
// Atestacao: o verificador envia um nonce unico e crescente; o
// aparelho responde HMAC-SHA256(chave do aparelho, nonce + medicao),
// onde a medicao e o SHA-256 de repo, sequencia e configuracao. O
// verificador recusa nonce repetido ou nao crescente, medicao
// divergente da esperada e assinatura invalida, e so libera comando
// ou segredo com medicao conforme. A chave do aparelho nunca vive
// neste repositorio.
#pragma once

#include <cstddef>
#include <cstdint>
#include <cstring>

namespace arpuro {

// Decisao anti-rollback (SUIT, RFC 9124): nunca voltar sequencia.
enum class DecisaoVersao { kAceita, kDowngradeRecusado };

inline DecisaoVersao DecidirVersao(uint32_t candidata,
                                   uint32_t persistida) {
  return candidata < persistida ? DecisaoVersao::kDowngradeRecusado
                                : DecisaoVersao::kAceita;
}

// Valor a persistir depois de aceitar: a sequencia so avanca.
inline uint32_t SequenciaPersistidaApos(uint32_t candidata,
                                        uint32_t persistida) {
  return candidata > persistida ? candidata : persistida;
}

// Atestacao remota: N/A neste repo. Superficie: sem comando de entrada: publica telemetria e alerta, nao recebe comando nem segredo remoto.
// Sem comando nem segredo entregue ao aparelho, nao ha o que o
// verificador liberar; ver docs/ESPECIALISTAS.md.

}  // namespace arpuro
