import { definirRoteiro } from '../../scripts/lib/roteiro.ts';

/**
 * Criar uma oferta dentro de um produto.
 * Pede um produto do checkout TheMembers. Usa AJUDA_PRODUTO_ID do .env ou o primeiro produto da lista.
 * Dados fictícios: oferta "Lançamento", R$ 200,00.
 *
 * NÃO VERIFICADO de ponta a ponta: escrito a partir do código (src/features/Products/Offers).
 * O seed local não tem o cadastro do checkout concluído. Sem `limpar`: exclua a oferta "Lançamento"
 * pelo menu de ações depois de gravar.
 */
export default definirRoteiro({
  chave: 'admin:/produto/edit/:id',
  slug: 'editar-produto',
  titulo: 'Como criar uma oferta',
  titulo_longo: 'Aula completa: ofertas, preços e formas de pagamento',

  inicio: () => (process.env.AJUDA_PRODUTO_ID ? `/produto/edit/${process.env.AJUDA_PRODUTO_ID}?tab=ofertas` : '/produto'),

  passos: [
    {
      id: 'abrir',
      fala: 'Cada produto pode ter várias ofertas. Uma oferta é um preço e uma forma de pagar, com um link de checkout só dela. Abra o produto na aba Ofertas.',
      curto: 'Abra o produto na aba Ofertas.',
      acao: async ({ page, clicar }) => {
        if (!/\/produto\/edit\//.test(page.url())) {
          await clicar(page.getByRole('link', { name: /^Abrir ofertas de/ }).first());
          await page.waitForURL(/\/produto\/edit\//, { timeout: 120_000 });
        }
        await page.getByRole('button', { name: 'Criar oferta' }).waitFor({ timeout: 120_000 });
      },
    },
    {
      id: 'criar',
      fala: 'Clique em Criar oferta.',
      curto: 'Clique em Criar oferta.',
      acao: async ({ page, clicar }) => {
        await clicar(page.getByRole('button', { name: 'Criar oferta' }).first());
        await page.getByText('Criar nova oferta').first().waitFor({ timeout: 30_000 });
      },
    },
    {
      id: 'nome',
      fala: 'Dê um nome que ajude você a reconhecer a oferta depois, como Lançamento ou Plano anual.',
      curto: 'Dê um nome para a oferta.',
      acao: async ({ page, digitar }) => {
        await digitar(page.getByPlaceholder('Ex: [PLANO PRO] InvestLab'), 'Lançamento');
      },
    },
    {
      id: 'preco',
      fala: 'Informe o preço desta oferta. O mínimo é cinco reais.',
      curto: 'Informe o preço.',
      acao: async ({ page, digitar }) => {
        await digitar(page.getByPlaceholder('0,00').first(), '20000');
      },
    },
    {
      id: 'detalhes',
      fala: 'Na aba Detalhes você escolhe o tipo de cobrança, venda única ou recorrente, e os dias de garantia. Depois de criada, a oferta não muda mais de tipo.',
      acao: async ({ page, destacar }) => {
        await destacar(page.getByText('Tipo de cobrança').first().locator('xpath=..'), 5);
      },
    },
    {
      id: 'pagamentos',
      fala: 'Na aba Pagamentos você define o número de parcelas no cartão, o prazo do Pix e o vencimento do boleto.',
      curto: 'Confira as formas de pagamento.',
      acao: async ({ page, clicar, destacar }) => {
        await clicar(page.getByRole('tab', { name: 'Pagamentos' }), { zoom: false });
        await destacar(page.getByText('Número de parcelas').first().locator('xpath=..'), 4);
      },
    },
    {
      id: 'salvar',
      fala: 'Quando terminar, clique em Criar oferta, no fim da tela.',
      curto: 'Clique em Criar oferta para salvar.',
      acao: async ({ page, clicar }) => {
        await clicar(page.getByRole('button', { name: 'Criar oferta' }).last());
        await page.getByText('A oferta foi criada para o produto').waitFor({ timeout: 60_000 });
      },
    },
    {
      id: 'link',
      fala: 'A oferta entra na lista com o link do checkout. Clique no link para copiar e divulgue onde quiser.',
      curto: 'Copie o link da oferta e divulgue.',
      min_s: 3,
      acao: async ({ page, destacar }) => {
        await destacar(page.locator('[data-testid="offer-row"]').first(), 4);
      },
    },
  ],
});
