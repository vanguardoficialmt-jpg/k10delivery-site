# Pagamento dividido e gaveta da loja · 03/12/2026

## O que mudou

**Pagamento dividido (balcão K10 e K11, funcionários e CEO)**
- Na tela **Receber** tem o botão **🔀 Dividir**: escolhe a forma (Pix, débito, crédito, dinheiro ou fiado),
  digita o valor e toca em **Adicionar**. Sem valor digitado, entra tudo o que falta. Repete até fechar o total.
- As partes de Pix/cartão vão para a maquininha da loja **uma de cada vez**. Dinheiro e fiado entram quando a
  maquininha aprovar tudo. Troco é calculado só sobre a parte em dinheiro.
- Se uma parte não passar (ex.: débito recusado) e outra já foi paga, aparece **"Falta receber R$ X"**:
  recebe o resto em outra forma (ou tenta de novo na maquininha) ou cancela a venda. Cancelada com parte já paga,
  fica "verificar" com o valor a devolver pelo app do Mercado Pago.
- No fiado entra só a parte do fiado. Acima do limite do cliente, pede a senha do CEO (como antes).
- Caixa, painel do CEO e visão geral separam cada parte na sua forma.

**Gaveta da loja compartilhada**
- Quem trabalha ao mesmo tempo na mesma loja (ex.: Pia e Flávio na K11) soma o dinheiro na **mesma gaveta**.
- Quem abre o caixa com a gaveta já em uso não lança troco inicial de novo.
- Quem sai antes **fecha o turno sem contar** (o dinheiro fica na gaveta).
- O **último a fechar conta a gaveta inteira** e o sistema confere contra a soma de todos.

## Arquivos

| Onde | Arquivo |
|---|---|
| Supabase (SQL) | `supabase/k10_pagamento_misto.sql` (forma `misto`, fiado só da parte, pedido com `payments`) |
| Supabase (função) | `supabase/functions/k10-totem/index.ts` (Verify JWT desligado, como antes) |
| Hostinger | `totem-4cfcdb9833.html`, `assets/js/totem.js`, `assets/css/balcao.css`, `assets/js/totem-painel.js`, `assets/js/visao-geral.js` |

Atenção: neste repositório `assets/js/app.js` e `assets/js/estoque-zerado.js` estão mais velhos que os do site no ar.
Não suba esses dois daqui.
