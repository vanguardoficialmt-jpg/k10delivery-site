# Vitrine da loja na tela inicial — PUBLICADA

Publicada no site oficial em 13/12/2026 (https://k10delivery.com.br/).
- `index.html` deste ramo = o `index.html` que está no ar (foto da loja no preload + `vitrine-loja.js?v=20261213`).
- Cópias de antes no servidor: `public_html/index.html.20261213-antes-vitrine.bak` e
  `public_html/assets/js/vitrine-loja.js.20261213-antes-conta-no-pagamento.bak`.
- Junto com a vitrine entrou: caixa nas portas (painel preto com LED), logo nova `assets/img/ui/logo-k10.png`,
  entrada direta na loja depois da idade e conta só na hora de pagar (passo "Sua conta" no caixa).

---
# Vitrine da loja na tela inicial — como publicar

Versão salva em 12/12/2026, testada em https://k10delivery.com.br/teste-vitrine.html

## O que já está no servidor (Hostinger, public_html)
- `assets/js/vitrine-loja.js` (versão 6)
- `assets/img/ui/loja-k10-1000.webp`, `loja-k10-1600.webp`, `loja-k10.webp`, `loja-k10-3840.webp`
  (foto do PDF em alta + letreiro original + caixinha Império Ultra no lugar da 2ª Budweiser)
- `teste-vitrine.html` (página de teste, com noindex)

## Para publicar no site oficial
1. Guardar uma cópia do `public_html/index.html` atual (ex.: `index-antes-vitrine.html`).
2. Trocar o `index.html` pelo deste ramo. São só 2 mudanças em relação ao atual:
   - o `preload` da imagem `palco-fundo.webp` vira o `preload` da `loja-k10-*.webp?v=6`;
   - depois de `estoque-zerado.js?v=2` entra `<script src="assets/js/vitrine-loja.js?v=6"></script>`.
3. Abrir https://k10delivery.com.br/ e conferir (computador e celular).

Não mexer no `app.js` do servidor: o do servidor tem 32 linhas a mais no fim (cupom fiscal K11)
que não estão no GitHub.

## Como funciona
- Combos: o banner antigo e a seção "Combos K10" só aparecem, embaixo da loja, com combo ativo no ADM.
- Produto esgotado/desativado aparece na foto, mas não entra no carrinho.
- Itens ainda não cadastrados (Spaten, Presidente, Jamel, bala, chocolate) passam a funcionar
  sozinhos quando forem cadastrados com esses nomes.
- Prévia do celular no computador: teste-vitrine.html?m=1#celular
