# Produto: Ar Puro



## Persona
Quem sente a dor que este projeto resolve, no contexto de uso real
descrito no README. Sem persona inventada além do uso documentado.

## Métrica de sucesso
A tarefa principal conclui sem erro e sem vazamento: suíte verde,
console limpo, demonstração abrindo e fluxo principal executável de
ponta a ponta por um usuário novo seguindo o "Como usar".

## Critérios de aceite
- Fluxo principal funciona como documentado, com estados de erro claros.
- Nenhum dado sai do dispositivo/serviço sem necessidade declarada
  (ver PRIVACY.md quando aplicável).
- Acessível por teclado, com foco visível e movimento reduzido.
- Regressão coberta por teste automatizado no CI.

## Produto, persona e métricas (ESP-01)

Jobs-to-be-done (JTBD): quando respondo pelo PMOC de um edifício climatizado, quero saber se o ar esteve dentro da ABNT NBR 17037:2023 entre uma visita e outra, para assinar o plano com leitura contínua e não com documento de gaveta.

Métrica North Star: ambientes com conformidade por parâmetro apurada no período e relatório de acompanhamento do PMOC gerado das leituras. Definição registrada neste documento; o painel roda local sem coleta, então nenhum valor é afirmado sem o registro do próprio responsável técnico.

Métrica de guarda: nenhum relatório se apresenta como análise laboratorial nem substitui o responsável técnico habilitado, e o CO2 é julgado como delta sobre o ar externo, nunca pelo teto fixo da norma revogada.

## Árvore de oportunidade e solução (ESP-01, baseline A131)

Método de Teresa Torres (Product Talk): resultado mensurável no topo, oportunidades do cliente no meio, soluções comparadas embaixo e teste de suposição antes de construir a próxima evolução.

Resultado: aumentar os ambientes com conformidade apurada no período e relatório gerado, que é a North Star acima, julgados pela norma vigente.

Oportunidades derivadas da dor documentada no README:

- O PMOC vira documento assinado uma vez e guardado; ninguém sabe se o ar esteve dentro da norma entre visitas.
- A referência mudou e quem ainda usa o teto fixo de CO2 da norma revogada reprova ou aprova pelo critério errado.
- Desvio de ar não tem cheiro nem alarme: sala lotada sem renovação passa do limite sem ninguém ver.
- O responsável técnico precisa dimensionar a renovação de ar externo e manter calendário de manutenção com vencidos, hoje em planilha solta.

Soluções comparadas:

| Solução | Como ataca a oportunidade | Custo e risco | Decisão |
|---|---|---|---|
| Sensor por ambiente com classificação contra a NBR 17037, alerta sustentado e relatório do PMOC das leituras | Mede de forma contínua, julga pela norma vigente e gera o documento do período | Sensor de baixo custo tem erro declarado perto da borda da faixa; limite registrado no README | Adotada: fecha medição, julgamento e relatório no mesmo ciclo |
| Medição pontual semestral com instrumento de referência | Número preciso no dia da coleta | Não mostra o período entre visitas, que é onde a sala reprova sem ninguém ver | Descartada como rota única: continua exigida para fungos e bactérias, como item de calendário, não como vigilância |
| Planilha do PMOC com calendário e médias digitadas | Organiza vencidos e inventário | Depende de digitação, não mede nada e não alerta desvio | Descartada: é o documento de gaveta com outra roupa |
| Plataforma predial comercial completa | Integra ar, energia e manutenção do edifício inteiro | Custo e implantação desproporcionais para o edifício que só precisa provar o PMOC | Descartada nesta etapa: entrega muito além da dor e cobra por isso |

Teste de suposição da próxima evolução (alerta ao responsável técnico fora do local, hoje buzzer e LED decidem no local e WhatsApp é opcional via gateway): hipótese declarada de que desvio sustentado acontece com o ambiente vazio ou sem quem ouça o buzzer, e o alerta local se perde. Método barato antes de construir: registrar, em instalação piloto, quantos alertas sustentados abriram sem ninguém no ambiente e quanto tempo levaram para ser vistos no painel. Limiar declarado antes, como hipótese e não como fato: só priorizar o alerta remoto se, em um mês de piloto, pelo menos um desvio sustentado passar um dia inteiro sem ser visto. Sem esse sinal, o alerta local basta.

## Classificação de Kano das funcionalidades (ESP-01, baseline A158)

Método de Kano e outros (1984): cada funcionalidade é classificada pelo efeito assimétrico de presença e ausência sobre a satisfação. Origem desta classificação: hipótese registrada com evidência do uso documentado no README, sem amostra de responsáveis técnicos; por isso nenhum coeficiente de satisfação ou de insatisfação é afirmado. Quando houver amostra, aplica-se o par de perguntas funcional e disfuncional e registram-se os coeficientes.

| Funcionalidade | Situação | Classe | Justificativa |
|---|---|---|---|
| Classificação parâmetro a parâmetro contra a NBR 17037:2023, com CO2 em delta sobre o externo | Existente | Obrigatória | Julgar pela norma revogada invalida cada veredito e o relatório inteiro |
| Falha de sensor alertando na hora | Existente | Obrigatória | Sensor morto em silêncio vira falso conforme, pior que ausência de medição |
| Alerta sustentado com histerese, sem piscar a cada leitura | Existente | Desempenho | Quanto menos alarme falso e mais rápido o desvio real, mais o alerta é levado a sério |
| Relatório de acompanhamento do PMOC gerado das leituras, em Markdown | Existente | Desempenho | Quanto mais pronto para a pasta do plano, menos retrabalho do responsável técnico |
| Simulador sem hardware com a física do ambiente | Existente | Atrativa | O responsável espera painel; ver a sala de aula reprovar e corrigir com renovação, antes de instalar, surpreende |
| Dimensionamento da renovação de ar externo pela ocupação real | Existente | Atrativa | É a conta que o técnico faz à mão; tê-la junto da leitura não era esperado de um medidor |
| Calendário de manutenção com vencidos e inventário com conta de TR | Existente | Desempenho | Valor cresce com a completude do calendário; vencido esquecido é o que reprova em fiscalização |
| Alerta remoto ao responsável técnico | Candidata | Desempenho | Vale na proporção do desvio que deixa de passar despercebido; entra se o teste de suposição acima passar do limiar |
| Exportação do período em planilha para o cliente do PMOC | Candidata | Desempenho | Facilita a prestação de contas sem mudar a medição |
| Índice único de 0 a 100 como veredito oficial do PMOC | Candidata | Reversa | O README declara que vale o veredito por parâmetro; índice como oficial esconderia o parâmetro reprovado; fora sem justificativa registrada |
| Tema visual do painel por edifício | Candidata | Indiferente | Não muda leitura, norma nem relatório; fora do plano sem justificativa registrada |

Regra de decisão: funcionalidade obrigatória incompleta reprova o lançamento, mesmo com atrativas prontas. Indiferente e reversa não entram sem justificativa registrada neste documento.
