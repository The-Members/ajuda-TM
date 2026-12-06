import { definirRoteiro } from '../../scripts/lib/roteiro.ts';

/**
 * Criar produto pela lista de produtos.
 * Pede uma organização com o cadastro do checkout concluído (senão a opção TheMembers abre o formulário de cadastro).
 * Dados fictícios: produto "Confeitaria do Zero", R$ 300,00.
 *
 * NÃO VERIFICADO de ponta a ponta: escrito a partir do código (src/features/Products/Create).
 * O seed local não tem o cadastro do checkout concluído. Sem `limpar`: o produto criado fica na lista;
 * desative pelo menu de ações depois de gravar.
 */
const PRODUTO = 'Confeitaria do Zero';

export default definirRoteiro({
  chave: 'admin:/produto',
  slug: 'produtos',
  titulo: 'Como criar um produto',
  titulo_longo: 'Aula completa: como criar um produto',

  inicio: () => '/produto',

  passos: [
    {
      id: 'abrir',
      fala: 'Em Produtos ficam todos os produtos que você vende. Para criar um novo, clique em Criar produto.',
      curto: 'Em Produtos, clique em Criar produto.',
      acao: async ({ page, clicar }) => {
        await clicar(page.getByRole('button', { name: 'Criar produto' }).first());
        await page.getByRole('dialog').getByText('Criar um novo produto').waitFor({ timeout: 30_000 });
      },
    },
    {
      id: 'checkout',
      fala: 'No campo Checkout, escolha TheMembers para vender com o nosso checkout.',
      curto: 'Escolha o checkout TheMembers.',
      acao: async ({ page, clicar }) => {
        await clicar(page.locator('#checkout_id'), { zoom: false });
        await clicar(page.getByRole('radio', { name: /TheMembers/ }).or(page.getByText('TheMembers', { exact: true })).first());
      },
    },
    {
      id: 'nome',
      fala: 'Digite o nome do produto. É o nome que o cliente vê na hora de pagar.',
      curto: 'Digite o nome do produto.',
      acao: async ({ page, digitar }) => {
        await digitar(page.getByRole('dialog').getByLabel('Nome do produto'), PRODUTO);
      },
    },
    {
      id: 'preco',
      fala: 'Agora o preço. Ele pode ir de quatro reais e noventa e nove centavos até duzentos mil reais.',
      curto: 'Informe o preço.',
      acao: async ({ page, digitar }) => {
        await digitar(page.getByRole('dialog').getByLabel('Preço'), '30000');
      },
    },
    {
      id: 'opcoes',
      fala: 'Em Mais opções você define a página de vendas, a descrição e como o conteúdo é entregue: área de membros, entrega externa ou evento presencial.',
      acao: async ({ page, clicar, destacar }) => {
        await clicar(page.getByRole('dialog').getByText('Mais opções'), { zoom: false });
        await destacar(page.locator('#item_type'), 3.5);
      },
    },
    {
      id: 'cobranca',
      fala: 'Aqui você também escolhe o tipo de cobrança. Venda única cobra uma vez. Recorrente é assinatura, cobrada toda semana, todo mês ou todo ano.',
      acao: async ({ page, destacar }) => {
        await destacar(page.getByRole('dialog').getByText('Tipo de cobrança').locator('xpath=..'), 5);
      },
    },
    {
      id: 'salvar',
      fala: 'Com o nome e o preço prontos, clique em Criar produto.',
      curto: 'Clique em Criar produto para salvar.',
      acao: async ({ page, clicar, memoria }) => {
        await clicar(page.getByRole('dialog').getByRole('button', { name: 'Criar produto' }));
        await page.waitForURL(/\/produto\/edit\/[^/?#]+/, { timeout: 120_000 });
        memoria.produto_id = new URL(page.url()).pathname.split('/').pop() ?? '';
        await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
      },
    },
    {
      id: 'pronto',
      fala: 'Pronto. O produto foi criado e você já está na tela dele, com a primeira oferta e o link do checkout para divulgar.',
      curto: 'Pronto. O produto já nasce com link de checkout para você divulgar.',
      min_s: 3,
      acao: async ({ page, destacar }) => {
        await destacar(page.locator('[data-testid="offer-row"]').first(), 4);
      },
    },
  ],
});
