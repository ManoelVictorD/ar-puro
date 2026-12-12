#include "pms.h"

namespace {
uint16_t bigEndian16(const uint8_t* p) {
  return static_cast<uint16_t>((static_cast<uint16_t>(p[0]) << 8) | p[1]);
}
}  // namespace

bool parsePmsFrame(const uint8_t* frame, std::size_t length, PmsReading& out) {
  if (frame == nullptr || length < kPmsFrameLength) return false;
  if (frame[0] != 0x42 || frame[1] != 0x4D) return false;
  if (bigEndian16(frame + 2) != 28) return false;

  uint32_t sum = 0;
  for (std::size_t i = 0; i < 30; i += 1) sum += frame[i];
  if (static_cast<uint16_t>(sum & 0xFFFF) != bigEndian16(frame + 30)) return false;

  // Valores "atmosféricos" (atm) — os indicados para ambiente real.
  out.pm1UgM3 = bigEndian16(frame + 10);
  out.pm25UgM3 = bigEndian16(frame + 12);
  out.pm10UgM3 = bigEndian16(frame + 14);
  return true;
}

void PmsStreamParser::reset() { index_ = 0; }

bool PmsStreamParser::feed(uint8_t byte, PmsReading& out) {
  if (index_ == 0) {
    if (byte != 0x42) return false;
    buffer_[index_++] = byte;
    return false;
  }
  if (index_ == 1 && byte != 0x4D) {
    // Ressincroniza: este byte pode ser o início do próximo quadro.
    index_ = (byte == 0x42) ? 1 : 0;
    if (index_ == 1) buffer_[0] = byte;
    return false;
  }
  buffer_[index_++] = byte;
  if (index_ < kPmsFrameLength) return false;
  index_ = 0;
  return parsePmsFrame(buffer_, kPmsFrameLength, out);
}
