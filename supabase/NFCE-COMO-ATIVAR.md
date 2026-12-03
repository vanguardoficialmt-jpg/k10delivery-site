# Cupom fiscal da K11 (NFC-e) · como ativar

O site emite a NFC-e da K11 pela **Focus NFe**, só na aba **🧾 Cupom fiscal K11** do Portal da Equipe,
só para o **gerente** e o **CEO**, e cada nota (e cada cancelamento) pede a **senha do CEO para notas**.
O token da Focus NFe, o CNPJ da K11 e essa senha ficam guardados na função `k10-nfce` do Supabase,
nunca no código do site.

## 1. Focus NFe (uma vez)

1. No painel da Focus NFe, cadastre a empresa **K11** com o CNPJ, a inscrição estadual, o endereço da K11
   e o regime **Simples Nacional**. A razão social e o endereço que saem na nota vêm desse cadastro.
2. Envie o **certificado digital A1** da K11 (arquivo .pfx e a senha dele).
3. Ative a **NFC-e** para a empresa e informe o **CSC** (ID e código), que é gerado no site da Sefaz-MT.
   A K11 precisa estar credenciada para NFC-e na Sefaz-MT: o contador ajuda nisso.
4. Copie os dois tokens da empresa: **produção** e **homologação** (teste).

## 2. Supabase · banco (uma vez)

SQL Editor › cole o arquivo `supabase/k10_nfce.sql` › Run.
Ele cria o histórico das notas, a trava da senha do CEO e o papel **gerente**.

## 3. Supabase · função `k10-nfce`

1. Edge Functions › Deploy a new function › Via Editor.
2. Nome: `k10-nfce`. Cole todo o arquivo `supabase/functions/k10-nfce/index.ts` › Deploy.
3. Nos detalhes da função, deixe **desligado** o "Enforce JWT Verification" (Verify JWT) (a própria função confere quem está logado,
   igual à `k10-pagamentos`).
4. Edge Functions › **Secrets** › adicione:

| Nome | O que colocar |
|---|---|
| `FOCUS_NFE_TOKEN` | token de **produção** da Focus NFe |
| `FOCUS_NFE_TOKEN_HOMOLOGACAO` | token de **homologação** (teste) |
| `FOCUS_NFE_AMBIENTE` | `homologacao` para testar · depois `producao` |
| `K11_CNPJ` | CNPJ da K11 |
| `NFCE_SENHA_CEO` | a senha que o CEO vai digitar para emitir e cancelar (mínimo 6 caracteres; não use a senha de login) |

Opcional: `NFCE_TRIBUTACAO` = `produto` só quando o contador confirmar CSOSN, CFOP e PIS/COFINS de cada
produto. Sem ele, toda nota sai no padrão simples do Simples Nacional (**CSOSN 102 · CFOP 5102**).

## 4. Hostinger (subir os arquivos)

Suba para a pasta do site, no mesmo lugar dos atuais:

- `equipe-c2d62835e4.html`
- `index.html`
- `assets/js/app.js`
- `assets/js/nfce-k11.js` (novo)
- `assets/js/estoque-zerado.js` (novo)
- `assets/css/nfce-k11.css` (novo)

A pasta `supabase/` **não** vai para a Hostinger.

## 5. Antes de vender

1. **Código de barras e NCM**: só produto com código de barras aparece no cupom, e sem NCM ele aparece
   apagado. Cadastre em *Preços e margem › Editar › Código de barras* (dá para passar o leitor) ou na
   tabela fiscal que fica embaixo do cupom (só o CEO vê).
2. **Teste** com `FOCUS_NFE_AMBIENTE=homologacao`: emita uma nota, abra o cupom, cancele. A tela mostra
   "Teste (homologação) · sem valor fiscal".
3. Troque para `FOCUS_NFE_AMBIENTE=producao`. A tela passa a mostrar "Produção · nota com valor fiscal".

## 6. Acesso do gerente

1. Supabase › Authentication › Users › Add user: `usuario@k10delivery.app` com senha forte (Auto Confirm).
2. Portal › Equipe › Novo acesso › Papel **Gerente K11 (só cupom fiscal)** › Liberar acesso.
3. Na entrada do portal o gerente escolhe **Gerente K11**. Ele só vê o cupom fiscal e a própria segurança.

## Regras que o sistema garante

- Cigarro e isqueiro nunca saem na nota da K11 (nem aparecem na lista).
- Preço é o **preço K11** do cadastro. Se o cliente pagou menos (ex.: R$ 47,00 na maquininha e R$ 48,00 no
  cadastro), a diferença sai como **desconto** na nota, até 30% do total. A nota nunca sai acima do cadastro.
  Vendas da maquininha Sicredi lidas do Gmail: veja `MAQUININHA-SICREDI-COMO-ATIVAR.md`.
- Senha do CEO errada 5 vezes: emitir e cancelar ficam bloqueados por 15 minutos para aquele usuário.
- Cancelar só até **30 minutos** depois da autorização, com motivo e senha do CEO.
- A mesma venda enviada duas vezes (internet caiu, toque duplo) não vira duas notas.
- Histórico: por dia, com filtros (hoje, ontem, 7 dias, mês), situação, busca, totais e Excel.
