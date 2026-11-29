# K10 · Totem de autoatendimento: como subir e ativar (29/11/2026)

> **Situação em 29/11/2026 03:30:** as partes A e B já foram feitas (banco, funções `k10-totem` e `k10-nfce` publicadas e arquivos enviados à Hostinger, com backup `*.20261129.bak`). Faltam as partes C, D e E, que dependem de você.

Este pacote traz as três mudanças da lista "Próximas mudanças no site":

1. **Cupom fiscal da K11 pela tabela fiscal.** Os impostos agora vêm da tabela fiscal de cada produto. O padrão do contador é CSOSN 500, CFOP 5405 e PIS/COFINS 08, com CEST obrigatório. Produto sem NCM ou sem CEST não sai na nota. A tela também mostra a lista dos produtos ainda sem código de barras, e cada nota vira uma venda do Balcão K11 com número, chave e XML para o pacote do contador.
2. **Site dos clientes.** Produto com estoque zerado ou sem estoque lançado não aparece.
3. **Totem de autoatendimento na K10, no tablet.**
   - O cliente paga na maquininha Point Pro 3 (Pix, débito ou crédito) ou em dinheiro no balcão.
   - O painel da equipe toca um "plim" a cada pedido.
   - O caixa do totem é aberto e fechado pelo portal, e o CEO vê o relatório de cada caixa.

> **Não use o Git da Hostinger.** Ele aponta para um repositório antigo. Suba os arquivos pelo Gerenciador de Arquivos.
> Faça as partes **na ordem**: primeiro o Supabase, depois a Hostinger.

---

## Parte A · Supabase

### A1. Banco de dados (uma vez)

1. Abra **Supabase › SQL Editor › New query**.
2. Cole **todo** o conteúdo de `2-supabase/k10_totem.sql`.
3. Clique em **Run** e espere aparecer "Success". Pode rodar de novo sem problema.

O que ele cria:
- o caixa do totem;
- a tabela das compras do totem;
- o papel "totem" na equipe;
- a gravação da venda paga como pedido de retirada na K10, que baixa o estoque K10.

### A2. Atualizar a função `k10-nfce` (cupom da K11)

1. Abra **Edge Functions › k10-nfce › Code**.
2. Apague o conteúdo do `index.ts` e cole o de `2-supabase/functions/k10-nfce/index.ts`.
3. Clique em **Deploy**.

> Depois disso, produto **sem CEST** não sai na nota da K11. Complete o CEST na aba Cupom fiscal K11, em "Cadastro fiscal dos produtos".

### A3. Criar a função `k10-totem` (nova)

1. Abra **Edge Functions › Deploy a new function › Via Editor**.
2. Dê o nome exatamente `k10-totem`.
3. Cole o conteúdo de `2-supabase/functions/k10-totem/index.ts`.
4. **Desligue o "Verify JWT"** (igual à k10-nfce: a própria função confere o login) e clique em **Deploy**.

### A4. Secrets: nenhum novo é obrigatório

O totem usa o mesmo `MP_ACCESS_TOKEN` do site, que é a conta do Mercado Pago no CPF por enquanto.

Para trocar a conta do Mercado Pago só do totem (por exemplo, quando sair o CNPJ):
1. Em **Edge Functions › Secrets**, crie `MP_TOTEM_ACCESS_TOKEN` e cole você mesmo o Access Token da conta nova.
2. Vincule a maquininha à conta nova.
3. No portal, escolha a maquininha de novo (aba 🖥️ Totem K10).

---

## Parte B · Hostinger (Gerenciador de Arquivos)

1. Abra **hPanel › Sites › k10delivery.com.br › Gerenciador de arquivos › `public_html`**.
2. **Backup.** Baixe uma cópia dos arquivos que serão trocados:
   - `index.html`
   - `equipe-c2d62835e4.html`
   - `assets/js/app.js`
   - `assets/js/nfce-k11.js`
   - `assets/css/nfce-k11.css`
   - `assets/js/estoque-zerado.js`
3. Envie o conteúdo da pasta `1-subir-na-hostinger` para dentro de `public_html`, **mantendo as pastas**. Quando perguntar, escolha **substituir**.

| Arquivo | O que é |
|---|---|
| `index.html` | site dos clientes (versões novas do app e do estoque) |
| `equipe-c2d62835e4.html` | portal da equipe (carrega o painel do totem) |
| `totem-4cfcdb9833.html` | **página do totem** (abra no tablet) |
| `totem.webmanifest` | deixa o totem abrir em tela cheia ao instalar no tablet |
| `assets/js/app.js` | usuário do totem não entra no portal; papel "Totem K10" na equipe |
| `assets/js/nfce-k11.js`, `assets/css/nfce-k11.css` | cupom K11 pela tabela fiscal, lista sem código, venda no Balcão K11, pacote do contador |
| `assets/js/estoque-zerado.js` | esconde do site produto com estoque 0 ou em branco |
| `assets/js/totem.js`, `assets/css/totem.css`, `assets/js/totem-anuncios.js` | o totem (telas, 3D, anúncios com preço) |
| `assets/js/totem-painel.js`, `assets/css/totem-painel.css` | painel do totem no portal (plim, entregar, dinheiro, caixa, relatório) |
| `assets/img/ui/totem-192.png`, `assets/img/ui/totem-512.png` | ícone do totem no tablet |

4. Abra o site e o portal com **Ctrl+F5**.

---

## Parte C · Maquininha Point Pro 3

1. A maquininha precisa estar vinculada à **mesma conta** do Mercado Pago do token em uso. Confira no app Mercado Pago, em Seu negócio › Maquininhas.
2. No **portal da equipe**, entre como CEO e abra a aba **🖥️ Totem K10 › Maquininha**:
   1. Toque em **Buscar maquininhas da conta**.
   2. Toque em **Ligar modo PDV**.
   3. **Desligue e ligue a maquininha.**
   4. Toque em **Usar no totem**.
3. ⚠️ No modo PDV a maquininha recebe as cobranças do totem.
   - Se você também digita valores direto nela no balcão, pergunte antes ao suporte do Mercado Pago se isso continua funcionando no modo PDV.
   - Para voltar ao normal, toque em **Voltar ao modo normal** e reinicie a maquininha.
   - Sem maquininha escolhida, o totem aceita só dinheiro.

## Parte D · Tablet

1. Crie o login do tablet no portal, na aba **🖥️ Totem K10 › Login do tablet**:
   - usuário `totem`;
   - uma senha forte de pelo menos 10 caracteres.
2. No tablet, abra no Chrome `https://k10delivery.com.br/totem-4cfcdb9833.html` e entre com esse usuário.
3. No menu ⋮ do Chrome, toque em **Instalar app** ou **Adicionar à tela inicial**. Abrindo pelo ícone, o totem fica em tela cheia.
4. No Android, ligue **Fixar app** (Configurações › Segurança). Assim o cliente não sai do totem. Deixe o tablet na tomada: a tela fica acesa enquanto o totem está aberto.
5. **Menu da equipe no tablet:** segure o logo K10 por 3 segundos. Ali você recarrega, põe em tela cheia ou desconecta o tablet.

## Parte E · Dia a dia (caixa, plim e dinheiro)

- **Abrir caixa.** No portal (CEO ou motorista logado), use o painel **Totem** no canto da tela. Informe o troco inicial e toque em **Abrir caixa do totem**. Sem caixa aberto, o totem mostra "Totem fechado".
- **Plim.** Toca quando o cliente paga ou escolhe dinheiro:
  - **Pago** (Pix ou cartão): entregue os produtos e toque em **✅ Entregue ao cliente**.
  - **Dinheiro**: receba o valor, entregue e toque em **💵 Recebi … e entreguei**. Só então a venda entra e o estoque baixa. Se o cliente desistir, toque em **Cancelar**.
  - Se o portal ficou parado sem nenhum toque, toque uma vez no painel para liberar o som.
- **Fechar caixa.** Toque em **Fechar caixa** e confira o resumo: Pix, débito, crédito, dinheiro e quanto deve ter na gaveta. Digite o **dinheiro contado** e toque em **Confirmar**. Aparece a diferença.
  - Não fecha se ainda houver dinheiro a receber ou cliente pagando na maquininha.
- **CEO.** A aba **🖥️ Totem K10 › Relatório dos caixas** mostra os caixas do mês, as vendas de cada caixa, a diferença e o botão Excel.
- As vendas do totem também aparecem em **Pedidos** e nos relatórios: origem "totem", retirada na K10, já pagas.

## Parte F · Teste antes de liberar para os clientes

1. Abra o caixa com R$ 0,00.
2. Faça uma compra pequena no **Pix** e uma no **débito**. Confira o plim, o número do pedido na tela e na via da maquininha, e o pedido em **Pedidos**.
3. Faça uma compra em **dinheiro** e toque em **Recebi**.
4. Feche o caixa e confira o relatório.
5. **Estoque.** O totem e o site só mostram produto com estoque lançado, e hoje quase todos estão em branco. Lance o estoque ou ligue, só no totem, **Opções › Mostrar produtos sem estoque lançado** (o site continua escondendo).

## Parte G · O que fica para depois

- **Cupom fiscal no totem (K10).** Fica desligado até o CNPJ da K10 ficar regular. Com CNPJ, IE, certificado e CSC cadastrados na Focus NFe, a emissão entra no ponto já preparado da função (`TOTEM_CUPOM_FISCAL`).
- **Lista de itens impressa na Point Pro 3.** O Mercado Pago só documenta a impressão personalizada para as Point Smart. A Pro 3 imprime o comprovante do pagamento com o **número do pedido**. Há uma opção de teste na aba do totem.
- **Contador.** A nota de teste da K11 de 28/11 saiu com CSOSN 102, CFOP 5102 e PIS 49. As próximas saem pela tabela: 500, 5405, 08 e CEST.
- **GitHub.** O PR #1 precisa de merge para o `main` ficar igual ao site.
