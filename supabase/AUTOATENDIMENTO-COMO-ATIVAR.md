# K10 · Autoatendimento K10 e K11: como publicar e usar (30/11/2026)

> **Situação em 30/11/2026 (madrugada):** **publicado.** Partes A e B feitas pelo Claude no Chrome:
> banco (`k10_autoatendimento.sql`) rodado, função `k10-totem` publicada (Verify JWT desligado) e arquivos enviados à Hostinger
> com backup `*.20261130.bak`. O site no ar é igual a este ramo (`autoatendimento-k10-k11`). Falta só a parte C (primeiro uso).

## O que muda

| Pedido | Como ficou |
|---|---|
| Usar no computador e no celular | A página do autoatendimento (`totem-4cfcdb9833.html`) abre em qualquer aparelho. Com o usuário do **funcionário**, ela vira o **balcão**: busca por nome ou código de barras, categorias, carrinho e receber. O tablet com o usuário **totem** continua igual (anúncios, cliente compra sozinho). |
| Também na K11 | Cada funcionário é da **K10**, da **K11** ou das duas. Na K11 valem o **preço K11** e o **estoque K11** (a venda baixa o estoque da K11). |
| Todo o catálogo (30/11/2026) | No autoatendimento (balcão K10, balcão K11 e totem) aparecem **todos os produtos do catálogo**, sem travar pelo estoque: inclusive produto **desativado no site** e a **tabacaria (cigarro, essência e isqueiro) também na K11**. Só no autoatendimento: o site dos clientes continua escondendo produto desativado ou com estoque zerado, e o cupom fiscal da K11 continua sem tabacaria. |
| Funcionário K10 ou K11 | O CEO cria no portal, aba **🖥️ Autoatendimento › Funcionários**: usuário, nome, loja e senha. |
| Caixa por loja e por funcionário | Cada funcionário abre e fecha **o próprio caixa** na loja dele. O caixa do tablet do totem continua separado. Fechar pede a senha. O CEO vê todos os caixas abertos e pode fechar o de quem esqueceu (com a senha dele). |
| Mesas e comandas | Botão **🍽️ Comandas**: Mesa 1 a 12 ou o nome do cliente. A comanda fica guardada no banco: abre em qualquer aparelho e salva sozinha. **Fechar conta** recebe do jeito normal. Cancelar comanda com itens pede a senha do CEO. |
| Fiado com limite que só o CEO libera | Botão **📒 Fiado**: o funcionário cadastra o cliente, mas o limite fica **R$ 0 até o CEO liberar** no portal. Venda acima do limite só passa se o CEO digitar a senha **na hora**. Pagamento do fiado entra no caixa de quem recebeu. |
| Desconto acima do limite só com a senha do CEO | O funcionário dá até **10%** sozinho (o CEO muda esse número em **Opções**). Acima disso, o CEO digita usuário e senha na tela. Fica registrado quem deu, quanto e quem autorizou. |
| Painel do CEO | Portal › **🖥️ Autoatendimento**: vendido hoje e no mês (K10, K11 e total), Pix, débito, crédito, dinheiro, fiado, descontos, totem x balcão, caixas abertos, vendas por funcionário, descontos do mês e comandas abertas. |
| Nota fiscal | Continua **sem nota fiscal** no autoatendimento, como você pediu. |

**Maquininha:** na K10, Pix, débito e crédito do balcão vão para a **Point Pro 3**, a mesma do totem. Um não atropela o outro: se a maquininha estiver ocupada com o totem, o balcão avisa. Também dá para marcar **"Já cobrei em outra maquininha"**. Na K11 o funcionário cobra na maquininha do balcão e confirma na tela.

---

## Parte A · Supabase (faça primeiro)

### A1. Banco de dados
1. Abra **Supabase › SQL Editor › New query**.
2. Cole **todo** o conteúdo de `supabase/k10_autoatendimento.sql`.
3. Clique em **Run** e espere aparecer "Success". Pode rodar de novo sem problema.

> ⚠️ Não rode de novo o `k10_totem.sql` depois disso. Ele voltaria o caixa para "um aberto só".

### A2. Função `k10-totem`
1. Abra **Edge Functions › k10-totem › Code**.
2. Apague o conteúdo do `index.ts` e cole o de `supabase/functions/k10-totem/index.ts`.
3. Confira que **Verify JWT** continua **desligado** e clique em **Deploy**.

Nenhum secret novo.

## Parte B · Hostinger (Gerenciador de Arquivos › `public_html`)

1. **Backup:** baixe uma cópia dos arquivos que serão trocados.
2. Envie estes arquivos, **mantendo as pastas**, e escolha **substituir**:

| Arquivo | O que é |
|---|---|
| `totem-4cfcdb9833.html` | página do autoatendimento (totem e balcão) |
| `assets/js/totem.js` | telas do totem e do balcão |
| `assets/css/totem.css` | visual do totem |
| `assets/css/balcao.css` | **novo**: visual do balcão, do computador e do celular |
| `equipe-c2d62835e4.html` | portal da equipe (versões novas) |
| `assets/js/totem-painel.js`, `assets/css/totem-painel.css` | painel do CEO, funcionários e fiado |
| `assets/js/app.js` | portal: funcionário do balcão na lista da equipe |
| `index.html` | só a versão nova do `app.js` |

3. Abra o site e o portal com **Ctrl+F5**.

> Não envie `assets/js/nfce-k11.js` nem `assets/css/nfce-k11.css`. A coluna "Código de barras" em Preços e margem ainda está em teste no ramo `nfce-k11`.

## Parte C · Primeiro uso

1. **CEO no portal**, aba 🖥️ Autoatendimento:
   - em **Funcionários**, crie cada funcionário com a loja dele (K10, K11 ou as duas);
   - em **Fiado**, libere o limite dos clientes de confiança;
   - em **Opções**, confira o desconto máximo sem senha (padrão 10%).
2. **Funcionário:** abre `https://k10delivery.com.br/totem-4cfcdb9833.html` no computador ou no celular e entra com o usuário dele.
   - No celular, dá para "Adicionar à tela inicial".
   - O CEO escolhe a loja na entrada e troca depois pelo menu ☰.
3. **Teste rápido:** abra o caixa com R$ 0,00, faça uma venda em dinheiro, uma comanda e uma venda no fiado, e feche o caixa. Confira no painel do CEO.

## Dia a dia do funcionário

- **💰 Caixa:** abrir com o troco, ver o resumo e fechar contando a gaveta (pede a senha).
- **Vender:** toque nos produtos, busque pelo nome ou passe o leitor de código de barras, depois toque em **Receber**.
- **Receber:** escolha Pix, Débito, Crédito, Dinheiro (com troco) ou Fiado. Para dar desconto, toque em **🏷️ Dar desconto**.
- **🍽️ Comandas:** toque na mesa para abrir e vá lançando; a comanda salva sozinha. Use **Guardar e sair** para atender outra mesa e **Fechar conta** quando o cliente for pagar.
- **📒 Fiado:** buscar cliente, ver quanto deve, receber pagamento e cadastrar cliente novo (fica esperando o CEO).
