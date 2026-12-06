import { definirRoteiro } from '../../scripts/lib/roteiro.ts';

/**
 * Vendas do checkout: período, indicadores, filtros, detalhe da venda e exportação.
 * Só navega e lê. Não reembolsa nem exporta nada.
 * Pede uma organização com o cadastro do checkout concluído e vendas no período.
 * Grave com um usuário dono da conta (AJUDA_LOGIN_EMAIL=owner@apple.com.br): o perfil Suporte
 * não vê os indicadores nem o botão Exportar.
 *
 * NÃO VERIFICADO de ponta a ponta: escrito a partir do código (src/features/TheBank/layouts/MySales).
 * O seed local não tem o cadastro do checkout concluído.
 */
export default definirRoteiro({
  chave: 'admin:/checkout#vendas',
  slug: 'vendas-checkout',
  titulo: 'Como acompanhar suas vendas',
  titulo_longo: 'Aula completa: a tela de Vendas',

  inicio: () => '/checkout?tab=vendas',

  passos: [
    {
      id: 'visao',
      fala: 'Esta é a tela de Vendas. Aqui você vê todos os pedidos feitos no seu checkout.',
      curto: 'Em Vendas você vê todos os pedidos do seu checkout.',
      acao: async ({ page, destacar }) => {
        await page.getByRole('heading', { name: 'Histórico de pedidos' }).waitFor({ timeout: 120_000 });
        await destacar(page.getByRole('tab', { name: 'Vendas', exact: true }), 2.5);
      },
    },
    {
      id: 'periodo',
      fala: 'No canto superior direito fica o período. A tela abre com os últimos trinta dias. Clique para escolher outras datas ou uma opção pronta, como Esse mês.',
      curto: 'Escolha o período no canto superior direito.',
      acao: async ({ page, clicar, esperar }) => {
        await clicar(page.locator('#date').first());
        await esperar(2500);
        await page.keyboard.press('Escape');
      },
    },
    {
      id: 'numeros',
      fala: 'Os indicadores acompanham o período. O Valor líquido é quanto você recebe pelas vendas aprovadas, já sem as taxas.',
      curto: 'O Valor líquido mostra quanto você recebe no período.',
      acao: async ({ page, destacar }) => {
        await destacar(page.getByText('Valor líquido').first().locator('xpath=ancestor::div[2]'), 4);
      },
    },
    {
      id: 'aprovacao',
      fala: 'A taxa de aprovação do cartão mostra, de cada cem tentativas, quantas foram aprovadas.',
      acao: async ({ page, destacar }) => {
        await destacar(page.getByText('Taxa de aprovação do cartão').first().locator('xpath=ancestor::div[2]'), 4);
      },
    },
    {
      id: 'filtros',
      fala: 'Use os filtros para achar o que procura: por status, por oferta ou por forma de pagamento.',
      curto: 'Filtre por status, oferta ou pagamento.',
      acao: async ({ page, clicar, esperar }) => {
        await clicar(page.getByRole('combobox', { name: /Status/ }).first(), { zoom: false });
        await esperar(2200);
        await page.keyboard.press('Escape');
      },
    },
    {
      id: 'busca',
      fala: 'Na busca, digite o nome, o e-mail ou o número do pedido.',
      acao: async ({ page, digitar, esperar }) => {
        const busca = page.getByLabel('Buscar vendas...');
        await digitar(busca, 'ana');
        await esperar(1500);
        await busca.fill('');
        await esperar(1200);
      },
    },
    {
      id: 'detalhe',
      fala: 'Clique em uma venda para abrir os detalhes: status, forma de pagamento, taxas e o valor que você recebe.',
      curto: 'Clique em uma venda para ver os detalhes.',
      acao: async ({ page, clicar }) => {
        await clicar(page.locator('tbody tr').first());
        await page.getByRole('dialog').waitFor({ timeout: 30_000 });
      },
    },
    {
      id: 'comprador',
      fala: 'Na aba Comprador ficam o nome, o e-mail e o celular de quem comprou. O celular abre uma conversa no WhatsApp.',
      acao: async ({ page, clicar }) => {
        await clicar(page.getByRole('dialog').getByRole('tab', { name: 'Comprador' }), { zoom: false });
      },
    },
    {
      id: 'exportar',
      fala: 'Para levar os dados para uma planilha, clique em Exportar. O relatório chega no e-mail do seu cadastro no checkout.',
      curto: 'Use Exportar para receber o relatório por e-mail.',
      acao: async ({ page, clicar, destacar, esperar }) => {
        await page.keyboard.press('Escape');
        await page.getByRole('dialog').waitFor({ state: 'hidden', timeout: 15_000 });
        await clicar(page.getByRole('button', { name: 'Exportar', exact: true }));
        await destacar(page.getByRole('button', { name: 'Exportar relatório' }), 3);
        await esperar(3000);
        await page.keyboard.press('Escape');
      },
    },
  ],
});
