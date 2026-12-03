# Maquininha Sicredi da K11 → Cupom fiscal K11 + pasta K10 no Drive · como ativar

O que fica funcionando:

1. Você passa a venda na maquininha Sicredi da K11 e o comprovante chega no Gmail
   (`comprovantes@firstdatacorp.com.br`). O Gmail guarda na pasta **K10/Maquininha K11**, deixa na
   aba Principal, marca como importante e o celular avisa.
2. Um script do Google lê o e-mail (valor, Pix/débito/crédito, código da transação) e manda para o site.
3. No Portal da Equipe › **🧾 Cupom fiscal K11**, aparece em cima **"💳 Maquininha Sicredi · N sem nota"**.
   Toque em **Fazer a nota**: o valor da maquininha entra no cupom e a forma de pagamento já vem marcada.
4. Passe as mercadorias. A barra em cima da lista mostra na hora: **Maquininha × Cupom × Desconto**.
   No cupom aparece o desconto de cada item, o **total da nota** (igual ao da maquininha), e para o CEO o
   **custo, lucro e margem** (com e sem o desconto).
5. Emita. A nota sai com o desconto (ex.: cadastro R$ 48,00, maquininha R$ 47,00 → desconto R$ 1,00).
6. O script guarda no **Google Drive**:
   - `K10 › Comprovantes maquininha K11 › AAAA-MM` → cada comprovante em PDF
   - `K10 › Notas fiscais K11 (NFC-e) › AAAA-MM` → cada nota: XML oficial + cupom em PDF
     (nota cancelada ganha também o XML do cancelamento; notas de teste vão para "Testes (sem valor fiscal)")

Regras que o sistema garante:

- O desconto na nota é no máximo **30%** do total (mais que isso é quase sempre valor digitado errado).
- Valor da maquininha **maior** que os produtos: não emite e avisa "Falta pôr produto".
- Nota ligada a uma venda da maquininha sai **com o mesmo valor** da maquininha.
- A mesma venda não vira duas notas. Nota recusada ou cancelada devolve a venda para "sem nota".
- "Ignorar" tira da lista uma venda que não leva nota (ex.: o teste de R$ 3,00). "Voltar" desfaz.
- O gerente vê a diferença e o desconto, mas **não** vê custo nem margem (só o CEO).
- Também dá para digitar o valor à mão no campo "Valor que passou na maquininha" (sem e-mail).

---

## 1. Supabase · banco (uma vez)

SQL Editor › cole o arquivo `supabase/k10_maquininha.sql` › **Run**.

## 2. Supabase · função `k10-nfce` (nova versão)

Edge Functions › `k10-nfce` › Code › troque tudo pelo arquivo `supabase/functions/k10-nfce/index.ts` › **Deploy**.
Continua com o "Verify JWT" **desligado**.

## 3. Google Apps Script (na conta camargoohm@gmail.com)

1. Abra **script.google.com** › **Novo projeto**. Nome: `K10 maquininha e Drive`.
2. Apague o que tiver e cole todo o arquivo `supabase/google-apps-script/K10-maquininha-e-drive.gs`. Salve.
3. Lá em cima escolha a função **instalar** › **Executar**. O Google pede permissão (Gmail, Drive e
   chamar sites externos): **Permitir**. Se aparecer "app não verificado", clique em *Avançado › Acessar*
   (o script é seu).
4. Abra o **Registro de execução**: ele mostra um **segredo** (letras e números).

## 4. Supabase · segredo do script

Edge Functions › **Secrets** › Add: nome `MAQUININHA_SEGREDO`, valor = o segredo que apareceu no passo 3.

## 5. Testar

No Apps Script, rode a função **testar**. O registro mostra como ele leu o último comprovante
(valor, forma, se é da K11) e `✅ Ligação com a função k10-nfce: segredo certo`.
Depois abra o Cupom fiscal K11: a venda de teste aparece em "sem nota" em até 1 minuto (toque em **Ignorar**).

## 6. Hostinger (subir os arquivos)

- `equipe-c2d62835e4.html`
- `assets/js/nfce-k11.js`
- `assets/css/nfce-k11.css`

A pasta `supabase/` **não** vai para a Hostinger.

## 7. Celular · aviso de comprovante

- **Android** (app Gmail): Configurações › sua conta › **Gerenciar notificações de marcadores** ›
  `K10/Maquininha K11` › ligar e escolher **Notificar todas as mensagens**.
- **iPhone** (app Gmail): Configurações › sua conta › Notificações › **Principal** (ou "Alta prioridade",
  porque o comprovante já chega marcado como importante).

## Se algo não aparecer

- Cupom mostra "Publique a nova versão da função": faltou o passo 2.
- Cupom mostra "Falta criar a tabela da maquininha": faltou o passo 1.
- Registro do script diz "Segredo da maquininha incorreto": o secret do passo 4 está diferente.
- A Sicredi mudar o e-mail do comprovante: ajuste `REMETENTE` no começo do script e o filtro do Gmail.
