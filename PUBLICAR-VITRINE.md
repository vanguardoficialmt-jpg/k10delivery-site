# 27/12/2026 — finalizar no computador (PRONTO, AINDA NÃO PUBLICADO)

- Arquivo novo `assets/js/finalizar-pc.js` (só no caixa da parede vermelha, no computador; no celular nada muda). Não altera o `vitrine-loja.js`.
- Tem: caixa na parede vermelha inteira, fotos maiores e sem corte, rodapé com total e botão verde da próxima etapa,
  "Aproveite e leve também" no pagamento (listas `COM` e `BARATOS`, só com estoque).
- Para publicar: 1) cópia do `index.html` do servidor; 2) enviar `assets/js/finalizar-pc.js`; 3) no `index.html` DO SERVIDOR
  acrescentar por último `<script src="assets/js/finalizar-pc.js?v=1"></script>`. Não subir o `index.html` deste ramo por cima.
- Janela estreita (loja com menos de 980 px de largura) continua no caixa antigo.
- Para desligar: tirar essa linha do `index.html`.

---
# 26/12/2026 — finalizar fácil no celular (PRONTO, AINDA NÃO PUBLICADO)

- Arquivo novo `assets/js/finalizar-facil.js` (só celular, até 760 px; no computador nada muda). Não altera o `vitrine-loja.js`.
- Motivo: a barra de baixo e a `#k10Barra` ("VER CARRINHO") cobriam o botão de seguir; só sobravam os números 1, 2, 3.
- Tem: tela cheia, um botão verde dizendo a próxima etapa, "Complete seu pedido" (lista `COM`), "Leve também por pouco" no
  pagamento (lista `BARATOS`, com o total novo), aviso do mínimo de R$ 15 e do ponto no mapa já na etapa certa.
- Para publicar: 1) cópia do `index.html` do servidor; 2) enviar `assets/js/finalizar-facil.js`; 3) no `index.html` DO SERVIDOR
  acrescentar, depois do `celular-novo.js`, a linha `<script src="assets/js/finalizar-facil.js?v=1"></script>`.
  Não subir o `index.html` deste ramo por cima: o do servidor pode ter mudanças depois de 22/12 (ex.: tag do Google).
- Conferir no celular depois: mapa e taxa de entrega, Pix/cartão e o botão "Termos de uso" (na prévia o mapa não carrega).
- Para desligar: tirar essa linha do `index.html`.

---
# 22/12/2026 — vitrine completa (loja-k10-t16 + parede-dir-v9)

- 23 produtos com estoque que não apareciam na vitrine entraram na foto. Prateleira de cima refeita (whiskys, gin, Campari, Mansão).
- `vitrine-loja.js` do servidor = a versão de 22/12 (freezers de gelo) + as trocas de `ferramentas/vitrine-t16-trocas.json`.
  O `vitrine-loja.js` deste ramo é o publicado em 22/12 à noite (igual ao servidor).
- Pack Budweiser saiu da foto a pedido (continua no catálogo).

---
# 15/12/2026 (01h) — celular: rolagem anda pela loja e vira em 3D (no ar: oficial e teste)

- No celular (até 760 px ou prévia `#celular`) a câmera 3D também liga: rolar para baixo anda pela parede da frente
  (esquerda → direita), vira 90° no canto para a parede da direita e anda por ela; arrastar de lado com o dedo e as setas
  fazem o mesmo caminho (setas param no canto, no fim da virada e no fim). Caixa aberto: a rolagem pausa (trilho recolhe).
  Com "reduzir movimento": volta ao arrastar com as paredes lado a lado. Funções: `celMede`, `camFrameCel`, `celArrasto`, `celSeta`.
- Montado por cima do commit 83f41f0 (outra conversa: caixa com foto/preço dos produtos e a rolagem de lado `klado`,
  que agora só liga se o 3D não puder ligar). As duas mudanças foram juntas para o oficial.
- Oficial: `vitrine-loja.js?v=20261215cel3d` (cópia: `vitrine-loja.js.20261215-antes-cel3d.bak`); teste: `?v=17`
  (cópia: `vitrine-loja-teste.js.20261215-antes-cel3d.bak`).

---
# 15/12/2026 (00h) — parede da direita v7 + nitidez + produtos novos (no ar: oficial e teste)

- `parede-dir-v7*.webp` (script `/home/claude/scripts/build_wall7.py` na sessão): estante melhorada do cliente (imagem do ChatGPT,
  armário bem maior), estante preta de LED da foto real no canto esquerdo, troféu real nítido, fotos reais dos produtos nos nichos,
  placa de proibição à esquerda, rodapé/chão/porta da parede anterior. TV da parede (`.kl-tv.larga`) à direita do armário.
- Paredes desenhadas em canvas no tamanho exato de pixels da tela (bloco "nitidez" no vitrine-loja.js), só no computador.
- Oficial: `vitrine-loja.js?v=20261215f` (cópia de antes: `vitrine-loja.js.20261215-antes-v7.bak`); teste: `?v=15`.
- Produtos novos no `k10_catalogo` (Supabase) + fotos em `assets/img/produtos` + ASSETS no catalogo.js do servidor
  (cópia: `catalogo.js.20261215-antes-produtos-novos.bak`): imperio-ultra-ln, michelob-ln, brahma-zero-ln, caracu-lata, h2oh-limao,
  schweppes-citrus, cheetos-requeijao, cheetos-parmesao, doritos (ligados, sem estoque lançado) e lokal-latao, cx-caracu, cx-lokal
  (desligados, sem preço).
- 15/12 00h30: fotos de schweppes-citrus (agora "Schweppes Água Tônica lata", 310 ml) e brahma-zero-ln no ar;
  catalogo.js?v=20261215fotos2 em index, teste-vitrine e equipe (cópia: `catalogo.js.20261215-antes-fotos-schweppes-brahma.bak`).

---
# 14/12/2026 (21h30) — produtos nítidos no armário (no ar: oficial e teste)

- `parede-dir-v6*.webp`: nos nichos do armário entram as fotos reais do catálogo (`assets/img/produtos`), com a perspectiva
  da parede, luz quente do LED e pilha de maços atrás: 16 cigarros, 10 essências, 3 Prudence, Camelinho e Catuaba.
  Halls, Trident, balas, seda, carvão e papel-alumínio continuam da foto. Pontos de clique iguais aos da v5.
- Oficial: `vitrine-loja.js?v=20261214d`; teste: `vitrine-loja-teste.js?v=13`.

---
# 14/12/2026 (21h) — PUBLICADO no site oficial

- `public_html/assets/js/vitrine-loja.js` = `assets/js/vitrine-loja.js` deste ramo (igual à página de teste aprovada).
- `public_html/index.html`: preload da foto `loja-k10-t15*` (?v=t15), `vitrine-loja.js?v=20261214c`, `estoque-zerado.js?v=6`,
  `app.js?v=66dc4a814c-nf2-auto1` (mesmos arquivos do servidor, só a versão para não usar cache antigo).
- Cópias de antes no servidor: `assets/js/vitrine-loja.js.20261214-antes-oficial.bak` e `index.html.20261214-antes-oficial.bak`.
- Conferido no ar: foto t15, parede v5, 2 telas de anúncios, 142 pontos, sem erro no console.

---
# 14/12/2026 (20h) — parede da direita nítida, produtos certos e tela de anúncios na porta

- Parede da direita v3 (`assets/img/ui/parede-dir-v3*.webp`): armário nítido da foto vertical do cliente colado na parede/chão da v2,
  sem o neon antigo da K10, com a placa de venda proibida a menores refeita (nítida).
- `SPOTS2` refeito ponto a ponto (antes vários estavam trocados: Zomo azul = Alphis, Zgy branco = Yogurt, Zomo verde = Strong Mint,
  Marlboro roxo = Forest, Marlboro vermelho/verde = Melancia, Dunhill = `carlton`, fileira de baixo: Adalya, Banana, Melancia,
  Frutas Roxas, Duas Goiabas; Prudence de cima = Morango, do meio = Uva, de baixo = tradicional; seda no display Zomo e na caixa Smoking).
- Tela de anúncios na porta preta, acima do "Carrinho vazio" (`.kl-tv`, bloco "tela de anúncios na porta"):
  passa os MESMOS anúncios do site (ADS17 c-cx, c-ln, c-refri, c-ene, c-drk, com as etiquetas de visor do adFrame),
  um de cada categoria por vez; sem tabacaria/essência, sem 600 ml e sem anúncio de produto esgotado; clique = openAdZoom.
  Todo anúncio preenche o quadro (sem faixa borrada): porta = 2 quadrados empilhados, Mansão sozinho, deitados passam devagar na horizontal;
  parede = deitados inteiros, 2 quadrados lado a lado, 3 Mansão lado a lado; o que sobrar passa devagar.
- Segunda tela (`.kl-tv.larga`, horizontal, maior) na parede da estante, à direita do armário: mesmos anúncios, começando no meio da lista.
- Parede da direita v5: armário da foto original (lateral/profundidade, luz original) só nivelado, pendurado acima do rodapé.

---
# 14/12/2026 (07h) — câmera 3D, parede da direita e local exato da entrega

- Página de teste (`vitrine-loja-teste.js`): no computador a loja fica parada na tela ao rolar e a câmera vira 90° para a
  parede da direita (`assets/img/ui/parede-dir-v1*.webp`, montada a partir da foto vertical do cliente, com parede e piso
  estendidos, placa de venda proibida a menores e o neon da K10). Chão e teto entre as paredes; o que fica atrás da câmera
  é cortado com clip-path. 38 pontos clicáveis na parede da direita (`SPOTS2`, 6º campo = 1). No celular as duas paredes
  ficam lado a lado (arrastar). Cópia de antes: `vitrine-loja-teste.js.20261214-antes-3d.bak`.
- Local exato da entrega (site oficial, teste e Portal da Equipe): `assets/js/local-entrega.js` + Leaflet 1.9.4 em
  `assets/js/vendor/leaflet/`; `.htaccess` com `tile.openstreetmap.org` (img-src) e `nominatim.openstreetmap.org`
  (connect-src). Cópias: `.htaccess.20261214-antes-mapa.bak`, `index.html`/`teste-vitrine.html`/`equipe-c2d62835e4.html`
  `.20261214-antes-mapa.bak`. Pedido leva `customer.lat/lng/geo/geoPrec`; a rota do entregador usa o ponto.
- Para levar a câmera 3D ao site oficial: copiar para o `vitrine-loja.js` as partes da foto t15, SPOTS2/parede2, CSS `.k3d`
  e o bloco "câmera 3D"; o `index.html` não precisa mudar.

---
# 14/12/2026 (06h) — página de teste com foto t14

- `loja-k10-t14*.webp`: ao lado da Presidente só vinho Campo Largo (área `vinho-campo-largo`, no lugar das caixinhas de doce);
  ao lado da Camelinho, Cantina da Serra 880 ml (3, área `cantina`) e 1,5 L (2, área `cantina-15`).
- Keleek: os 3 primeiros pacotes (Batata Ondulada) = `batata-keleek`, os 6 seguintes = `keleek`.
- Catálogo (só na página de teste, no fim do `vitrine-loja-teste.js`): em "Todos" os subgrupos seguem na mesma grade e o
  nome do subgrupo vai no alto do cartão. Cópias: `vitrine-loja-teste.js.20261214-antes-t14.bak`, `catalogo.js.20261214-antes-mousse.bak`.
- Bolacha Mousse ativa no site, mas sem estoque lançado o site esconde (estoque-zerado.js trata estoque vazio como zero).

---
# 14/12/2026 (manhã) — seda

- Banco: `seda` (Seda caixinha, livreto Zomo Mini Black 50 folhas) R$ 7,00 no site, K10 e K11; `seda-unidade` (1 folha) R$ 1,00,
  desativada no site (só autoatendimento). Ligadas em `k10_embalagens`: 50 unidades = 1 caixinha. Estoque ainda em branco
  (no site a caixinha só aparece depois de lançar o estoque K10).
- Fotos em `assets/img/produtos`: seda.webp/.png e seda-unidade.webp/.png; `catalogo.js` com as duas no ASSETS
  (cópia: `catalogo.js.20261214-antes-seda.bak`); `index.html` com `catalogo.js?v=20261214seda` (cópia: `index.html.20261214-antes-seda.bak`).

---
# 14/12/2026 — já no servidor (ramo produtos-balcao-20261214)

- Página de teste: foto `loja-k10-t13*.webp` (4 tamanhos) com 2 Heineken lata 350 ml no meio da fileira das Heineken
  (porta 3, fileira 3: 2 Heineken 269, 2 Heineken 350, 2 Heineken Zero); `vitrine-loja-teste.js` com a área
  `heineken-lata-350` e a Spaten ligada pelo id `spaten`. Cópia de antes: `assets/js/vitrine-loja-teste.js.20261214-antes-heineken350.bak`.
- `catalogo.js`: foto da Original 300 ml (`original-300.png`) e Spaten com `?v=20261214`. Cópia: `catalogo.js.20261214-antes-original300.bak`.
- Fotos novas em `assets/img/produtos`: bala-freegells, pirulito-bigbig, palheiro-pequeno, palheiro-grande, bolacha-mousse
  (só autoatendimento), original-300 (.png e .webp) e spaten.webp (lata; cópia do logo antigo em `spaten.webp.20261214-antes.bak`).
- Banco: catuaba R$ 8,00 ativa (estoque 10); Spaten lata 350 ml R$ 7,00 (36); Heineken lata 350 ml estoque 36 (caixinha = 3);
  bala, pirulito, palheiros e bolacha Mousse desativados no site (aparecem só no balcão).
- Envio de arquivos: pelo File Browser da Hostinger (srv811-files), API `/api/resources/...` (o SSH está desligado no plano).
- Para o site oficial: trocar no `vitrine-loja.js` a FOTO para `loja-k10-t13` (`?v=t13`), as áreas da porta 3 e da geladeira 6
  pelas do `vitrine-loja-teste.js`, e no `index.html` o preload da foto.

---
# Teste em andamento (13/12/2026) — geladeira de refrigerantes reorganizada

Só na página de teste https://k10delivery.com.br/teste-vitrine.html (o site oficial não mudou).
- Fileira 1: linha Coca-Cola (2 L, Zero 2 L, 1,5 L, Zero 1,5 L, 1 L, 600 ml).
- Fileira 2: Fanta Laranja, Sukita, Fanta Uva, Sprite, Guaraná Antarctica, Pepsi (2 L).
- Fileira 3: Lebrinha 1,5 L (2), Lebrinha 500 ml (2), Puríssima 500 ml (2), Red Bull, Monster e Monster Mango Loco
  (área `monster-mango-loco` aparece quando o produto for cadastrado). Saíram Sprite, Guaraná, Sprite Zero e Kitubaína.
- Fileira 4: só os 6 Mansão Maromba (Whisky, Double Darkness, Tigrinho, Maçã Verde, Vodka, Melancia), maiores e nítidos; o Vulcano ficou só na geladeira das latinhas.
- Latinhas (5ª porta), fileira 1: só Coca (4), Coca Zero (3), Fanta Laranja (3), Fanta Uva (3) e Sprite (4); saiu o Guaraná lata.
- Latinhas 2ª fileira: Guaraná lata (4), Del Valle Uva lata (3), Del Valle Pêssego lata (3), Tônica (3).
- Latinhas 3ª fileira: Del Valle 1 L Maracujá, Pêssego e Uva + Kapo Maracujá, Morango e Uva.
- Latinhas 4ª fileira: só Gatorade (3 Uva, 3 Cool Blue, 2 Morango, 2 Laranja, 2 Limão).
- Latinhas 5ª fileira: Cantina 880 ml (2), Cantina 1,5 L (2, maior), Catuaba Tropical (2) e Vulcano 2 L; as águas saíram (estão na geladeira de refrigerantes).
- Foto nova: `assets/img/ui/loja-k10-t12*.webp` (4 tamanhos; t7 a t11 eram etapas anteriores).
- Sabores novos do Gatorade (Morango, Laranja) entram por um bloco no fim do `app.js` do servidor (FLAVORS) + `sabores` no banco. Script: `assets/js/vitrine-loja-teste.js`
  (cópia do vitrine-loja.js com a foto t12 e as áreas de clique novas).
- No servidor: `teste-vitrine.html` passou a carregar a foto t7 e o vitrine-loja-teste.js
  (cópia de antes: `teste-vitrine.html.20261213-antes-geladeira.bak`).

Para publicar no oficial: trocar no `vitrine-loja.js` a FOTO para `loja-k10-t12` (`?v=t12`) e as
áreas de clique da geladeira 6 pelas do vitrine-loja-teste.js, e no `index.html` o preload da foto.

---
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
