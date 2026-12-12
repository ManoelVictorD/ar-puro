// ar-puro — parser do quadro PMS5003 (Plantower), módulo puro.
//
// Quadro de 32 bytes (modo ativo, UART 9600 8N1):
//   [0]=0x42 [1]=0x4D [2..3]=comprimento (28) big-endian
//   [4..5]=PM1,0 CF=1  [6..7]=PM2,5 CF=1  [8..9]=PM10 CF=1
//   [10..11]=PM1,0 atm [12..13]=PM2,5 atm [14..15]=PM10 atm
//   [16..27]=contagens de partículas por tamanho
//   [28]=versão [29]=erro [30..31]=checksum (soma dos bytes 0..29)
//
// O parser valida cabeçalho, comprimento e checksum: quadro corrompido é
// rejeitado inteiro (nunca vira leitura parcial — fail-closed).
#pragma once

#include <cstddef>
#include <cstdint>

struct PmsReading {
  uint16_t pm1UgM3;
  uint16_t pm25UgM3;
  uint16_t pm10UgM3;
};

constexpr std::size_t kPmsFrameLength = 32;

// Analisa um quadro completo. Retorna false se inválido.
bool parsePmsFrame(const uint8_t* frame, std::size_t length, PmsReading& out);

// Parser incremental de fluxo UART: alimente byte a byte; retorna true
// quando um quadro válido completo foi decodificado em `out`.
class PmsStreamParser {
 public:
  bool feed(uint8_t byte, PmsReading& out);
  void reset();

 private:
  uint8_t buffer_[kPmsFrameLength] = {};
  std::size_t index_ = 0;
};
