# Taxa de entrega por distância (19/12/2026)

## Já está no Supabase
- Tabelas `k10_taxa_entrega` (tabela do CEO, 1 linha) e `k10_taxa_cotacoes` (cotações, 3 dias).
- Funções: `k10__taxa_cotar`, `k10_taxa_entrega_info`, `k10_taxa_entrega_cotar` (reserva em linha reta),
  `k10_taxa_entrega_ler` / `k10_taxa_entrega_salvar` (portal, só CEO).
- `k10_criar_pedido`: com a tabela ligada, entrega exige `customer.lat/lng`, usa a cotação `feeQuote`
  (30 min, mesmo ponto) ou calcula de novo; fora da área recusa; sem frete grátis; guarda o ponto e `feeInfo`.
  Versão de antes: `k10_criar_pedido_ANTES_20261219.sql`.
- View `k10_config`: `freeShipping` = 0 e `taxaDist` = true quando a tabela está ligada.
- Edge Function `k10-taxa-entrega` (verify_jwt off): distância pela rua (OSRM) e cotação.

## Situação em 19/12 04h
A tabela ficou DESLIGADA (`ativo: false`) porque os arquivos do site ainda não foram publicados
(o Chrome desconectou na hora de gravar). Enquanto desligada, tudo funciona como antes (R$ 7 fixo).

## Para publicar no site (Hostinger, public_html)
1. Criar `assets/js/taxa-entrega.js` (este ramo).
2. Aplicar as trocas de `trocas-no-servidor.json` (cada trecho aparece 1 vez) em
   `assets/js/app.js` (lista "app"), `assets/js/vitrine-loja.js` e `assets/js/vitrine-loja-teste.js` (lista "vit").
   A última troca da lista "vit" tira a tela de idade da entrada (idade só na criação da conta).
3. Em `index.html`, `teste-vitrine.html` e `equipe-c2d62835e4.html`: depois de
   `<script src="assets/js/local-entrega.js?v=1"></script>` pôr `<script src="assets/js/taxa-entrega.js?v=1"></script>`
   e subir a versão do app.js / vitrine-loja.js no `?v=`.
4. Ligar a tabela: `update k10_taxa_entrega set dados = jsonb_set(dados,'{ativo}','true') where id = 1;`
   (ou marcar "Taxa por distância ligada" na aba nova do portal).
Gravação pelo gerenciador de arquivos novo do hPanel: o cliente `famulusStore.client` (readFile/writeFile);
`writeFile` com texto deu `network_error` — testar com Blob.
