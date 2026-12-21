// ESP-09 (2026-12-21): anti-rollback e atestacao remota (RFC 9334)
// na camada pura do firmware, sem hardware e sem rede.
#include <cstdint>
#include <cstring>
#include <unity.h>

#include "esp09_guard.h"

using namespace arpuro;

void setUp() {}
void tearDown() {}

static void test_downgrade_recusado_upgrade_aceito() {
  TEST_ASSERT_EQUAL(DecisaoVersao::kDowngradeRecusado, DecidirVersao(2, 3));
  TEST_ASSERT_EQUAL(DecisaoVersao::kDowngradeRecusado, DecidirVersao(0, 1));
  TEST_ASSERT_EQUAL(DecisaoVersao::kAceita, DecidirVersao(4, 3));
  TEST_ASSERT_EQUAL(DecisaoVersao::kAceita, DecidirVersao(3, 3));
  TEST_ASSERT_EQUAL(DecisaoVersao::kAceita, DecidirVersao(1, 0));
  // A sequencia persistida so avanca, nunca recua.
  TEST_ASSERT_EQUAL_UINT32(4, SequenciaPersistidaApos(4, 3));
  TEST_ASSERT_EQUAL_UINT32(3, SequenciaPersistidaApos(2, 3));
  TEST_ASSERT_EQUAL_UINT32(3, SequenciaPersistidaApos(3, 3));
}

int main() {
  UNITY_BEGIN();
  RUN_TEST(test_downgrade_recusado_upgrade_aceito);

  return UNITY_END();
}
