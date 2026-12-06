---
titulo: Como acompanhar suas vendas
resumo: Veja quanto você vendeu, encontre qualquer pedido e abra os detalhes de cada venda em um só lugar.
passos:
  - Abra Vendas no menu lateral.
  - Escolha o período no canto superior direito.
  - Filtre por status, oferta ou forma de pagamento.
  - Clique em uma venda para ver os detalhes.
  - Use Exportar para receber o relatório por e-mail.
video_curto: { url: null, poster: null, duracao_s: null }
video_longo: { url: null, poster: null, duracao_s: null, titulo: null }
relacionados: [admin:/checkout#assinaturas, admin:/checkout#solicitarreembolso, admin:/checkout#carteira, admin:/produto]
idioma: pt
---

A tela **Vendas** mostra todos os pedidos feitos no seu checkout. Você chega nela pelo menu lateral, em **Vender > Vendas**.

## Antes de começar

Você precisa ter o cadastro do checkout concluído. Se ainda não tiver, a tela abre o formulário de cadastro no lugar das vendas. Termine o cadastro e volte.

## 1. Escolha o período

No canto superior direito fica o botão com as datas. A tela abre mostrando os **últimos 30 dias**.

Clique no botão para mudar. Você pode digitar as duas datas ou escolher uma opção pronta, como **Hoje**, **Últimos 7 dias**, **Esse mês** ou **Todo o tempo**.

## 2. Leia os números do período

Logo abaixo ficam os indicadores. Eles sempre acompanham o período e os filtros escolhidos.

- **Gráfico**: a evolução das vendas no período.
- **Valor líquido**: quanto você recebe pelas vendas aprovadas, já sem as taxas. Clique nos pontinhos do card para ver **Reembolsos**, com o total devolvido.
- **Taxa de aprovação do cartão**: de cada 100 tentativas no cartão, quantas foram aprovadas. Esse número é atualizado a cada 30 minutos.

Os valores começam escondidos. Clique no ícone de olho para mostrar.

## 3. Encontre uma venda

Use os filtros acima dos indicadores:

- **Status**: por exemplo, Paga, Aguardando pagamento, Pagamento recusado ou Reembolsada.
- **Ofertas**: escolha uma ou mais ofertas. Elas aparecem agrupadas por produto.
- **Pagamento**: cartão de crédito, Pix ou boleto.

Para voltar ao começo, clique em **Limpar**. Atenção: esse botão também apaga o período. Escolha as datas de novo depois de limpar.

Na tabela **Histórico de pedidos** você também pode:

- Trocar entre **Vendas únicas** e **Recorrentes** (cobranças de assinatura).
- Digitar em **Buscar vendas...** para procurar por nome, e-mail ou número do pedido.
- Clicar em **Visualizar** para escolher quais colunas aparecem.
- Clicar em **Carregar mais 20** no fim da lista para ver vendas mais antigas.

## 4. Abra os detalhes de uma venda

Clique em qualquer linha da tabela. Um painel abre na lateral com o número da venda e o e-mail de quem comprou.

O painel tem estas abas:

- **Detalhes**: status, forma de pagamento, datas, ofertas compradas, taxas e o valor que você recebe.
- **Comprador**: nome, e-mail, documento e celular. O celular abre uma conversa no WhatsApp.
- **Endereço**: aparece quando a compra tem endereço de cobrança.
- **Histórico**: tudo o que aconteceu com a venda, em ordem.
- **UTMs**: de qual campanha ou anúncio a venda veio.

### O que significa cada status

| Status | O que quer dizer |
|---|---|
| Paga ou Concluída | O pagamento foi aprovado. |
| Aguardando pagamento | O Pix ou boleto foi gerado e ainda não foi pago. |
| Pagamento recusado | O cartão não passou. O motivo aparece logo abaixo. |
| Reembolso pendente | Você pediu o reembolso e ele está sendo processado. |
| Reembolsada | O dinheiro já voltou para o cliente. |
| Chargeback | O cliente contestou a compra no banco. |
| Expirada ou Cancelada | O pagamento não foi feito a tempo ou foi cancelado. |

## 5. Reembolse uma venda

1. Abra a venda e fique na aba **Detalhes**.
2. Clique em **Reembolsar**, no fim do painel.
3. Escolha o **Motivo do reembolso**.
4. Clique em **Confirmar reembolso**.

O valor devolvido é sempre o total da venda. O reembolso leva até 48 horas e o status muda para **Reembolso pendente**.

O botão **Reembolsar** só aparece para o dono da venda, em vendas únicas que ainda podem ser reembolsadas.

## 6. Exporte um relatório

1. Clique em **Exportar**, ao lado do período.
2. Escolha o tipo de relatório: **Vendas**, **Eventos de transação** ou **Assinaturas**.
3. Confira o período e os filtros. Eles já vêm iguais aos da tela.
4. Clique em **Exportar relatório**.

O arquivo CSV chega no e-mail do seu cadastro no checkout. Ele não é baixado na hora. Se já existir um relatório sendo gerado, espere ele chegar antes de pedir outro.

## Exemplo

Ana Souza quer saber quanto vendeu do curso dela em novembro. Ela abre **Vendas**, escolhe **Mês passado** no período e marca a oferta do curso em **Ofertas**. O card **Valor líquido** mostra R$ 5.000,00. Para conferir uma compra, ela digita o e-mail do cliente na busca e clica na linha.

## Perguntas comuns

**Não vejo os cards nem o botão Exportar.** Seu usuário tem o perfil de Suporte. Peça a um administrador da conta.

**A lista ficou vazia depois de limpar os filtros.** O botão Limpar também apaga o período. Escolha as datas outra vez.

**O relatório não chegou.** Confira a caixa de spam do e-mail cadastrado no checkout. Relatórios grandes demoram alguns minutos.
