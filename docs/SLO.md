# SLO e recuperação — Ar Puro

- **Objetivo:** demonstração/serviço disponível e íntegro; orçamento
  de erro mensal de 1% das verificações de uptime (quando há uptime).
- **Detecção:** workflow de uptime/console do CI; falha abre alerta e
  só fecha com recuperação verificada, nunca por silêncio.
- **Recuperação:** rollback pela release anterior (docs/ROLLBACK.md);
  dado local do usuário não é tocado pela recuperação.
- **Revisão:** SLO e orçamento revistos a cada rotação de especialistas.

## Quando chamar uma pessoa (ESP-20, 2026-12-26)

No Ar Puro, chamar pessoa exige desvio sustentado, nunca leitura solta:
CO2 ou PM2.5 acima do limite da NBR 17037 pelo tempo de sustentação do
motor de alertas, com histerese na volta, porque aí a ação existe, ventilar
o ambiente, trocar filtro ou investigar a fonte, e o impacto é a saúde de
quem ocupa a sala. Falha de sensor chama na hora, pois sem medição o PMOC
vira achismo. Pico de um minuto, porta aberta e calibração programada não
chamam ninguém: ficam no histórico para o relatório de acompanhamento.
A demonstração pública fora do ar segue a mesma régua pela sonda horária.
