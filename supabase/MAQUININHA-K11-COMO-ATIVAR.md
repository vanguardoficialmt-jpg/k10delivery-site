# Maquininha da K11 (outra conta do Mercado Pago) · 02/12/2026

A maquininha da K11 fica numa conta do Mercado Livre/Mercado Pago diferente da K10 (mesmo CPF).
Cada loja agora cobra na sua maquininha, com o token da sua conta:

| Loja | Onde cobra | Conta do Mercado Pago (secret no Supabase) |
|---|---|---|
| K10 | totem (tablet) e balcão da K10 | `MP_TOTEM_ACCESS_TOKEN` ou `MP_ACCESS_TOKEN` (a do site), como antes |
| K11 | balcão da K11 (Flávio, Pia, CEO na K11) | `MP_K11_ACCESS_TOKEN` (novo) |

Só funciona com maquininha que aceita integração (modo PDV): Point Smart 1 e 2, Point Pro 2 e 3.
Point Mini, Point Air e Point Tap não recebem cobrança do sistema.

## O que mudou no código

- `supabase/functions/k10-totem/index.ts`: o token e a maquininha são escolhidos pela loja da venda
  (cobrar, conferir, cancelar e imprimir). `terminais`, `modo_pdv`, `modo_normal` e `configurar` aceitam `{ loja }`.
  A maquininha da K11 fica guardada em `k10_totem_config.opcoes` (`k11_terminal_id`, `k11_terminal_nome`): não precisa de SQL.
  Venda no cartão/Pix sem maquininha pronta só entra se vier marcada "Já cobrei em outra maquininha".
- `assets/js/totem-painel.js`: a seção "Maquininhas · K10 e K11" do portal tem um bloco por loja
  (Buscar maquininhas da conta, Usar na loja, Ligar modo PDV).
- `assets/js/totem.js` (versão que está na Hostinger, que é mais nova que a do GitHub): a tela do balcão da K11
  passa a mandar a cobrança para a maquininha da K11 e o "Conectar maquininha" mostra os passos também para a K11.

## Passo a passo (André)

1. **Token da conta da K11.** Entre em <https://www.mercadopago.com.br/developers/panel/app> logado na conta
   do Mercado Pago **da maquininha da K11** (não a da K10). Crie uma aplicação (ex.: "K11 Balcão"), escolhendo
   pagamentos presenciais / Point. Em **Credenciais de produção**, copie o **Access Token** (começa com `APP_USR-`).
2. **Guardar o token.** Supabase › Edge Functions › **Secrets** › Add new secret:
   nome `MP_K11_ACCESS_TOKEN`, valor = o token copiado. Salve. (Cole você mesmo; o token não vai para o site.)
3. **Escolher a maquininha.** Portal da equipe › 🖥️ Autoatendimento › **Maquininhas · K10 e K11** › bloco **K11**:
   - 🔎 Buscar maquininhas da conta da K11;
   - **Ligar modo PDV** na maquininha da K11 e depois desligar e ligar a maquininha;
   - **Usar na K11**.
4. **Testar.** Entre no autoatendimento como funcionário da K11, faça uma venda pequena no débito ou Pix e veja
   a cobrança aparecer na maquininha da K11.
