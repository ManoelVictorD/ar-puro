// Testes Unity do parser PMS5003 (firmware/src/pms.h/.cpp).
#include <unity.h>

#include <cstdint>
#include <cstring>

#include "pms.h"

void setUp() {}
void tearDown() {}

// Monta um quadro PMS5003 válido com os valores atmosféricos dados.
static void buildFrame(uint8_t frame[32], uint16_t pm1, uint16_t pm25,
                       uint16_t pm10) {
  std::memset(frame, 0, 32);
  frame[0] = 0x42;
  frame[1] = 0x4D;
  frame[2] = 0;
  frame[3] = 28;
  auto put16 = [&frame](int offset, uint16_t value) {
    frame[offset] = static_cast<uint8_t>(value >> 8);
    frame[offset + 1] = static_cast<uint8_t>(value & 0xFF);
  };
  put16(4, pm1);
  put16(6, pm25);
  put16(8, pm10);
  put16(10, pm1);
  put16(12, pm25);
  put16(14, pm10);
  uint32_t sum = 0;
  for (int i = 0; i < 30; i += 1) sum += frame[i];
  put16(30, static_cast<uint16_t>(sum & 0xFFFF));
}

void test_parse_valid_frame() {
  uint8_t frame[32];
  buildFrame(frame, 5, 12, 20);
  PmsReading reading{0, 0, 0};
  TEST_ASSERT_TRUE(parsePmsFrame(frame, 32, reading));
  TEST_ASSERT_EQUAL_UINT16(5, reading.pm1UgM3);
  TEST_ASSERT_EQUAL_UINT16(12, reading.pm25UgM3);
  TEST_ASSERT_EQUAL_UINT16(20, reading.pm10UgM3);
}

void test_rejects_corrupted_checksum() {
  uint8_t frame[32];
  buildFrame(frame, 5, 12, 20);
  frame[12] ^= 0xFF;  // corrompe sem atualizar o checksum
  PmsReading reading{0, 0, 0};
  TEST_ASSERT_FALSE(parsePmsFrame(frame, 32, reading));
}

void test_rejects_bad_header_and_short_frame() {
  uint8_t frame[32];
  buildFrame(frame, 5, 12, 20);
  PmsReading reading{0, 0, 0};
  TEST_ASSERT_FALSE(parsePmsFrame(frame, 20, reading));
  frame[0] = 0x00;
  TEST_ASSERT_FALSE(parsePmsFrame(frame, 32, reading));
  TEST_ASSERT_FALSE(parsePmsFrame(nullptr, 32, reading));
}

void test_stream_parser_resynchronizes() {
  uint8_t frame[32];
  buildFrame(frame, 7, 30, 45);
  PmsStreamParser parser;
  PmsReading reading{0, 0, 0};
  // Lixo antes do quadro + quadro byte a byte.
  TEST_ASSERT_FALSE(parser.feed(0x00, reading));
  TEST_ASSERT_FALSE(parser.feed(0x42, reading));
  TEST_ASSERT_FALSE(parser.feed(0x00, reading));  // cabeçalho falso
  bool decoded = false;
  for (int i = 0; i < 32; i += 1) {
    if (parser.feed(frame[i], reading)) decoded = true;
  }
  TEST_ASSERT_TRUE(decoded);
  TEST_ASSERT_EQUAL_UINT16(30, reading.pm25UgM3);
  TEST_ASSERT_EQUAL_UINT16(45, reading.pm10UgM3);
}

void test_stream_parser_two_frames() {
  uint8_t first[32];
  uint8_t second[32];
  buildFrame(first, 1, 2, 3);
  buildFrame(second, 4, 5, 6);
  PmsStreamParser parser;
  PmsReading reading{0, 0, 0};
  int decoded = 0;
  for (int i = 0; i < 32; i += 1) {
    if (parser.feed(first[i], reading)) decoded += 1;
  }
  TEST_ASSERT_EQUAL_UINT16(2, reading.pm25UgM3);
  for (int i = 0; i < 32; i += 1) {
    if (parser.feed(second[i], reading)) decoded += 1;
  }
  TEST_ASSERT_EQUAL_INT(2, decoded);
  TEST_ASSERT_EQUAL_UINT16(5, reading.pm25UgM3);
}

static void fixChecksum(uint8_t frame[32]) {
  uint32_t sum = 0;
  for (int i = 0; i < 30; i += 1) sum += frame[i];
  frame[30] = static_cast<uint8_t>(sum >> 8);
  frame[31] = static_cast<uint8_t>(sum & 0xFF);
}

void test_rejects_sensor_error_and_impossible_values() {
  uint8_t frame[32];
  PmsReading reading{0, 0, 0};
  buildFrame(frame, 5, 12, 20);
  frame[29] = 0x07;  // byte de erro do sensor
  fixChecksum(frame);
  TEST_ASSERT_FALSE(parsePmsFrame(frame, 32, reading));
  buildFrame(frame, 5, 2000, 10);  // PM2,5 > PM10: impossível
  TEST_ASSERT_FALSE(parsePmsFrame(frame, 32, reading));
}

void test_stream_parser_recovers_overlapped_frame() {
  uint8_t valid[32];
  buildFrame(valid, 7, 30, 45);
  // Quadro corrompido de 10 bytes seguido do válido sobreposto: o parser
  // ressincroniza no cabeçalho dentro do buffer e decodifica o válido.
  PmsStreamParser parser;
  PmsReading reading{0, 0, 0};
  const uint8_t garbage[10] = {0x42, 0x4D, 0, 28, 1, 2, 3, 4, 5, 6};
  bool decoded = false;
  for (uint8_t byte : garbage) parser.feed(byte, reading);
  for (int i = 0; i < 32; i += 1) {
    if (parser.feed(valid[i], reading)) decoded = true;
  }
  TEST_ASSERT_TRUE(decoded);
  TEST_ASSERT_EQUAL_UINT16(30, reading.pm25UgM3);
}

int main(int, char**) {
  UNITY_BEGIN();
  RUN_TEST(test_parse_valid_frame);
  RUN_TEST(test_rejects_corrupted_checksum);
  RUN_TEST(test_rejects_bad_header_and_short_frame);
  RUN_TEST(test_stream_parser_resynchronizes);
  RUN_TEST(test_stream_parser_two_frames);
  RUN_TEST(test_rejects_sensor_error_and_impossible_values);
  RUN_TEST(test_stream_parser_recovers_overlapped_frame);
  return UNITY_END();
}
