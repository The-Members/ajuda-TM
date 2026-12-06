import path from 'node:path';
import { definirRoteiro } from '../../scripts/lib/roteiro.ts';

/**
 * Criar curso: da área de membros até o curso criado.
 * Dados fictícios: curso "Confeitaria do Zero", de Ana Souza. O curso criado é apagado no fim (`limpar`).
 */
const CURSO = 'Confeitaria do Zero';
const CAPA = path.join(import.meta.dirname, 'capa-exemplo.png');

export default definirRoteiro({
  chave: 'admin:/content/create/course',
  slug: 'criar-curso',
  titulo: 'Como criar um curso',
  titulo_longo: 'Aula completa: como criar um curso',

  inicio: ({ tenant }) => `/plataformas/edit/${tenant}`,

  passos: [
    {
      id: 'abrir',
      fala: 'Para criar um curso, abra a sua área de membros. Na aba Conteúdo, clique em Novo curso.',
      curto: 'Na sua área de membros, clique em Novo curso.',
      acao: async ({ page, clicar }) => {
        await clicar(page.getByRole('link', { name: 'Novo curso' }).first());
        await page.waitForURL(/\/content\/create\/course\//, { timeout: 120_000 });
        await page.locator('#course-name').waitFor({ timeout: 120_000 });
      },
    },
    {
      id: 'nome',
      fala: 'Digite o nome do curso. É esse nome que o seu aluno vai ver. Repare que o título da tela muda enquanto você digita.',
      curto: 'Digite o nome do curso.',
      acao: async ({ page, digitar }) => {
        await digitar(page.locator('#course-name'), CURSO);
      },
    },
    {
      id: 'banner',
      fala: 'Agora envie o banner horizontal, que é a capa do curso. O tamanho ideal é mil quatrocentos e quarenta por setecentos e trinta pixels.',
      curto: 'Envie o banner horizontal, que é a capa do curso.',
      acao: async ({ page, destacar, esperar }) => {
        await destacar(page.getByText('clique aqui').first().locator('xpath=ancestor::div[3]'), 2);
        await esperar(900);
        await page.locator('input[type=file][aria-label="file upload"]').first().setInputFiles(CAPA);
        await page.getByRole('heading', { name: 'Recortar imagem' }).waitFor({ timeout: 30_000 });
      },
    },
    {
      id: 'recorte',
      fala: 'Ajuste o corte da imagem, se precisar, e clique em Concluir.',
      curto: 'Ajuste o corte e clique em Concluir.',
      acao: async ({ page, clicar }) => {
        await page.waitForTimeout(900);
        await clicar(page.getByRole('button', { name: 'Concluir' }));
        await page.getByRole('heading', { name: 'Recortar imagem' }).waitFor({ state: 'hidden', timeout: 30_000 });
      },
    },
    {
      id: 'avancadas',
      fala: 'Em Exibir opções avançadas você encontra o que não é obrigatório: a descrição, o formato de exibição dos módulos e as outras capas.',
      acao: async ({ page, clicar, destacar }) => {
        await clicar(page.getByRole('button', { name: 'Exibir opções avançadas' }), { zoom: false });
        await destacar(page.getByText('Formato de exibição').locator('xpath=..'), 3);
      },
    },
    {
      id: 'jornada',
      fala: 'Ligue a Jornada obrigatória se você quer liberar as aulas em sequência. Assim o aluno só abre a próxima aula depois de concluir a anterior.',
      acao: async ({ page, destacar }) => {
        await destacar(page.getByText('Jornada obrigatória').locator('xpath=ancestor::div[2]'), 4);
      },
    },
    {
      id: 'criar',
      fala: 'Com o nome e a capa prontos, clique em Criar curso.',
      curto: 'Clique em Criar curso.',
      acao: async ({ page, clicar, memoria }) => {
        await clicar(page.getByRole('button', { name: 'Criar curso' }));
        await page.waitForURL(/\/content\/update\/course\/[^/]+\/[^/?#]+/, { timeout: 120_000 });
        memoria.curso_id = new URL(page.url()).pathname.split('/').pop() ?? '';
        await page.getByRole('button', { name: 'Criar módulo' }).waitFor({ timeout: 120_000 });
      },
    },
    {
      id: 'pronto',
      fala: 'Pronto, o curso foi criado e você já está na tela dele, com as abas Módulos, Informações e Certificado.',
      curto: 'Pronto, o curso foi criado e você já está na tela dele.',
      min_s: 3,
    },
    {
      id: 'modulos',
      fala: 'O próximo passo é criar os módulos e, dentro deles, as aulas. Comece por Criar módulo.',
      curto: 'Agora crie os módulos e as aulas.',
      acao: async ({ page, destacar, apontar }) => {
        const botao = page.getByRole('button', { name: 'Criar módulo' });
        await apontar(botao);
        await destacar(botao, 3.5);
      },
    },
    {
      id: 'publicar',
      fala: 'O curso já nasce publicado. Se você quer montar tudo com calma antes de mostrar aos alunos, abra a aba Informações e clique em Despublicar curso.',
      curto: 'Quer montar com calma antes de mostrar? Em Informações, clique em Despublicar curso.',
      acao: async ({ page, clicar, destacar, apontar }) => {
        await clicar(page.getByRole('tab', { name: 'Informações' }), { zoom: false });
        const botao = page.getByRole('button', { name: 'Despublicar curso' });
        await apontar(botao);
        await destacar(botao, 4);
      },
    },
  ],

  /** Apaga o curso criado, para a gravação poder rodar de novo sem sujar o ambiente. */
  limpar: async ({ page, tenant, base, memoria }) => {
    if (!memoria.curso_id) return;
    const token = (await page.context().cookies(base)).find(c => c.name === 'token')?.value;
    const api = (process.env.AJUDA_API_URL || 'http://localhost:8001').replace(/\/$/, '');
    const resposta = await page.request.delete(`${api}/api/auth/cursos/delete/${tenant}/${memoria.curso_id}`, {
      headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
    });
    if (!resposta.ok()) throw new Error(`a API respondeu ${resposta.status()} ao apagar o curso ${memoria.curso_id}`);
  },
});
