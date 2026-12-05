# Fiado do CEO · Visão geral nova · caixinha ↔ lata (05/12/2026)

## O que mudou

**Visão geral**
- Abre no dia de **hoje**. Setas ◀ ▶ e calendário para ver qualquer dia; "Mês" e "Tudo" continuam.
- **Fiado não conta no dia em que saiu.** Aparece separado ("Saiu no fiado — não conta ainda") e entra na venda
  e no lucro **no dia em que o cliente paga**. Cada pagamento quita a compra mais antiga primeiro e leva junto o
  lucro proporcional daquela compra.
- Gráfico **dia a dia** (custo da mercadoria + lucro). Passe o mouse/dedo para ver o dia, toque para abrir o dia.
  Usa o custo de "Preços e margem": preencheu um custo, o gráfico se ajusta sozinho. Botão "Ver em tabela".
- Fiado na Visão geral é só **resumo**: falta receber, atrasado, vence em 7 dias, pago no período e as datas para receber.
- **Mercadoria em dinheiro**: caixinha e lata ligadas contam uma vez só (antes a Skol aparecia duas vezes:
  lata R$ 2.708,90 + caixinha R$ 2.788,00). Botão **🔗 Caixinha ↔ lata** para ver, ligar e desligar.
- "Resultado do mês com gastos" também conta o fiado só quando é pago.

**Aba 📒 Fiado (nova, só o CEO)**
- Falta receber, atrasado, vence em 7 dias, lucro dentro do fiado, pago no mês, tempo médio para pagar.
- Gráficos: quanto tempo o fiado demora para pagar (com o lucro de cada faixa), o que falta receber por situação,
  e semana a semana o que saiu no fiado × o que foi pago (com o lucro).
- Datas para receber (30 dias), clientes com extrato, data de pagamento editável em cada compra.
- **Lançar fiado**: cliente + produtos + **valor a mais** (lucro do fiado) + **data de pagamento**. Baixa o estoque.
- **Cliente novo / já devendo** e **📜 Dívida antiga**: o cliente deve um valor à K10 **sem mercadoria**
  (não mexe no estoque, não vira venda; entra quando pagar, com o lucro que você informar).
- **Aviso de atraso**: número de atrasados no botão da aba, alerta na Visão geral e um aviso quando o portal abre.

**Balcão (autoatendimento)**
- No fiado aparece **📅 Data de pagamento** (padrão: hoje + prazo do CEO, 30 dias). Sai no comprovante.

## Arquivos

| Onde | Arquivo |
|---|---|
| Supabase (SQL Editor) | `supabase/k10_fiado_gestao.sql` (só acrescenta; pode rodar de novo) |
| Hostinger | `equipe-c2d62835e4.html`, `assets/js/fiado-dados.js` (novo), `assets/js/visao-geral.js`, `assets/js/fiado-ceo.js` (novo), `assets/css/visao-geral.css`, `assets/css/fiado.css` (novo), `assets/js/totem.js` |

Ordem: primeiro o SQL, depois a Hostinger. Sem o SQL a aba Fiado avisa que falta rodar o arquivo.
`assets/js/app.js`, `assets/js/estoque-zerado.js`, `assets/js/sangria.js` e `totem-4cfcdb9833.html` estão mais novos
na Hostinger do que aqui: **não suba esses daqui**.
