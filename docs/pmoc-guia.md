# Guia do PMOC — Lei 13.589/2018 e ABNT NBR 17037:2023

> Resumo prático para quem opera o ar-puro. Não é parecer jurídico nem
> substitui o responsável técnico habilitado nem a leitura integral das
> normas citadas.

## Quem é obrigado

A **Lei nº 13.589, de 4 de janeiro de 2018**, art. 1º, determina que
**todos os edifícios de uso público e coletivo** com ambientes de ar
interior climatizado artificialmente disponham de um **Plano de
Manutenção, Operação e Controle — PMOC** dos sistemas de climatização,
para eliminar ou minimizar riscos à saúde dos ocupantes. Ambientes de
uso restrito (processos produtivos, laboratoriais, hospitalares) também
se enquadram, obedecendo ainda a regulamentos específicos.

O art. 3º manda que os sistemas e o PMOC obedeçam a parâmetros de
qualidade do ar — poluentes físicos, químicos e biológicos, tolerâncias
e métodos de controle — e aos requisitos do projeto de instalação. O
parágrafo único remete aos padrões da ANVISA e às normas técnicas da
ABNT.

## Qual norma vale hoje para os parâmetros

A antiga **Resolução RE nº 9/2003 da ANVISA** (padrões referenciais de
qualidade do ar interior) foi **revogada pela RDC nº 886/2024**, com
efeitos desde 25/07/2024. A referência técnica passou a ser a
**ABNT NBR 17037:2023** — *Qualidade do ar interior em ambientes não
residenciais climatizados artificialmente — Padrões referenciais*.

Valores de referência divulgados pela ABRAVA a partir da norma (a norma
completa é documento pago da ABNT):

| Parâmetro | Valor de referência |
|---|---|
| Temperatura do ar | 21 °C a 26 °C |
| Umidade relativa | 35% a 65% (faixa recomendada) |
| Velocidade do ar | até 0,20 m/s |
| CO₂ | até 700 ppm **acima** da concentração do ar externo |
| PM10 | até 50 µg/m³ (média de 24 h) |
| PM2,5 | até 25 µg/m³ (média de 24 h) |
| Fungos no ar | até 750 UFC/m³, relação interior/exterior até 1,5 |
| Bactérias mesófilas | 500 UFC/m³ (valor referencial divulgado) |

Mudanças em relação à RE 9/2003 que mais pegam quem opera: o CO₂ deixou
de ser teto fixo de 1.000 ppm e passou a ser **700 ppm acima do ar
externo** (é preciso medir o externo); as partículas deixaram de ser
"aerodispersoides totais" e viraram **PM2,5 e PM10**; a velocidade do ar
apertou de 0,25 para 0,20 m/s; temperatura e umidade viraram faixas
únicas, sem verão/inverno.

## O que o PMOC precisa conter

O conteúdo mínimo está no art. 6º da **Portaria GM/MS nº 3.523/1998**
(a portaria que regulamenta a manutenção dos sistemas e que a prática
fiscalizatória continua usando):

1. Identificação do estabelecimento e dos ambientes climatizados;
2. Inventário dos sistemas/equipamentos (tipo, localização, capacidade);
3. Descrição das atividades de manutenção;
4. **Periodicidade** de cada atividade;
5. Recomendações para situações de falha e emergência.

Quem responde é o proprietário, o locatário ou o preposto. Quando a
capacidade total passa de **5 TR (60.000 BTU/h)**, a portaria exige
**responsável técnico habilitado** mantido pelo responsável pelo imóvel.

## Onde o ar-puro entra

O PMOC de papel, assinado uma vez e guardado na gaveta, não prova que o
ar esteve dentro da norma entre uma visita e outra. O ar-puro cobre a
parte de **controle contínuo**:

- **Medição contínua** de CO₂, temperatura, umidade e partículas
  (SCD41 + PMS5003 no ESP32), julgada parâmetro a parâmetro contra a
  NBR 17037:2023 — inclusive o CO₂ como delta sobre o ar externo;
- **Alerta sustentado** (histerese) quando um parâmetro sai da norma —
  renovação insuficiente, filtro saturado, umidade alta — antes de virar
  reclamação de ocupante ou autuação;
- **Relatório de acompanhamento** com conformidade por parâmetro no
  período, médias de 24 h de PM2,5/PM10, inventário, calendário de
  manutenção com vencidos e recomendações derivadas dos desvios;
- **Calendário de manutenção** com as periodicidades do plano (filtros
  mensais, bandeja/dreno, serpentina, captação de ar externo, dutos,
  análise laboratorial semestral, calibração dos sensores).

O que o ar-puro **não** faz: análise laboratorial de fungos/bactérias
(coleta e laboratório, semestral — entra como item de calendário),
assinatura de responsável técnico e leitura integral da norma. O
relatório gerado declara esses limites no próprio texto.

## Fontes

- Lei nº 13.589/2018 — texto oficial (Presidência da República).
- Portaria GM/MS nº 3.523/1998 — conteúdo mínimo do PMOC e responsável
  técnico acima de 5 TR.
- ABNT NBR 17037:2023 — padrões referenciais (valores divulgados pela
  ABRAVA; norma completa no catálogo da ABNT).
- RDC ANVISA nº 886/2024 — revogação da RE nº 9/2003.
