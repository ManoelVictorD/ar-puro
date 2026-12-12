# Calibração e limites de medição

Sensor barato bem calibrado vale mais que sensor caro abandonado. Este
documento registra o que cada sensor mede, com que erro, e como manter
a medição honesta ao longo do tempo — porque o relatório do PMOC só vale
o que a medição vale.

## SCD41 (CO₂, temperatura, umidade)

- CO₂ por princípio fotoacústico; precisão típica de ±(40 ppm + 5% da
  leitura). Temperatura ±0,8 °C e umidade ±6% UR típicos no módulo —
  ou seja: perto da borda da faixa (21/26 °C, 35/65%), trate o veredito
  como indicação e confirme com instrumento de referência antes de
  autuar ou comemorar.
- **Autocalibração (ASC)**: o SCD41 recalibra sozinho assumindo que, em
  algum momento da semana, o ambiente esteve em ar externo (~420 ppm).
  Em ambiente ocupado 24 h (hospital, academia 24 h), essa premissa
  falha e a leitura deriva para baixo — desligue o ASC nesses casos e
  calibre manualmente.
- **Calibração manual em ar externo (FRC)**: leve o sensor (ou o
  ambiente, com renovação máxima e sem ocupantes por algumas horas) ao
  ar externo conhecido, compare e aplique o offset. O simulador traz
  `outdoorCalibrationOffsetPpm` para essa conta e rejeita referência
  absurda.
- A referência externa importa: a NBR 17037 julga o **delta** sobre o
  ar externo. Em centro urbano, o externo pode passar de 450 ppm;
  meça na captação de ar em vez de assumir 420 ppm para sempre.

## PMS5003 (PM2,5 / PM10)

- Espalhamento de luz: precisão típica de ±10 µg/m³ abaixo de
  100 µg/m³ e ±10% acima. Umidade alta (> 70%) infla a leitura
  (partícula higroscópica cresce) — mais um motivo para manter a
  umidade dentro da faixa.
- A ventoinha e o laser têm vida útil; leitura que congela ou some é
  tratada como FALHA pelo firmware (sem quadro válido por 30 s), nunca
  como ar limpo.
- Limpeza periódica das aberturas com ar comprimido seco, sem tocar na
  ótica.

## Ritmo de calibração no PMOC

O calendário do plano inclui **calibração dos sensores a cada 180 dias**,
junto com a análise laboratorial semestral. Na prática:

1. Compare CO₂/temperatura/umidade com um instrumento de referência no
   mesmo ponto, por pelo menos 30 minutos de ocupação típica;
2. Registre desvio e correção no PMOC (o relatório tem campo de
   ocorrências nas recomendações);
3. Se o desvio passar do dobro da precisão típica, troque o sensor —
   medição contínua com sensor morto é pior que nenhuma, porque gera
   prova falsa de conformidade.

## Limites declarados

- Não é instrumento de análise laboratorial: fungos e bactérias
  (750 UFC/m³, relação I/E) continuam exigindo coleta e laboratório.
- Velocidade do ar (até 0,20 m/s) não é medida por este kit; entra na
  classificação quando um anemômetro fornecer o valor.
- O índice 0–100 do painel é indicador operacional, não índice da
  norma.
