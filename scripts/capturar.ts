/**
 * Tira os prints de um guia no painel local e calcula os destaques laranja pela posição real dos elementos.
 *
 *   yarn capturar financeiro/sacar            (guia em guias/rascunho/pt ou guias/pt)
 *   yarn capturar financeiro/sacar --so 2     (só o print 2)
 *   yarn capturar financeiro/sacar --tema dark (só um tema; o padrão tira escuro e claro)
 *
 * Cada bloco `figura` do guia traz um pedido de captura:
 *
 *   captura:
 *     url: /checkout?tab=carteira
 *     acoes:                      # opcional: o que fazer depois de abrir a tela
 *       - clicar: Sacar           # texto visível (botão, link ou aba)
 *       - preencher: Valor        # rótulo ou placeholder do campo
 *         valor: "150,00"
 *       - esperar: Confirmar saque
 *       - rolar: Dados bancários  # traz o elemento para a tela
 *     alvos:
 *       - letra: A
 *         texto: Sacar
 *         papel: button           # button | link | tab | field | text
 *         seletor: null           # opcional: seletor CSS quando o texto não basta
 *
 * Figuras com a mesma `imagem` usam o mesmo print: a tela é aberta uma vez e cada figura ganha suas marcas.
 * Saída: img/<imagem>.pt.jpg (escuro) e img/<imagem>.pt.claro.jpg (claro), 800x500, e as `marcas` gravadas no guia.
 * Só roda em ambiente local (login pelo Mailpit, igual ao `yarn gravar`).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import type { BrowserContext, FrameLocator, Locator, Page, Route } from 'playwright';
import { parse, stringify } from 'yaml';
import { RAIZ, carregarEnv } from './lib/comum.ts';
import type { Bloco, Guia, Marca } from './lib/guia.ts';
import { ALTURA, ESTADO, LARGURA, abrirNavegador, baseUrl, garantirLogin, limparAmbiente } from './lib/sessao.ts';

type Acao = { clicar?: string; preencher?: string; valor?: string; esperar?: string; rolar?: string; pausa?: number; seletor?: string };
type Alvo = { letra: string; texto?: string; papel?: string; seletor?: string | null; folga?: number };
// `encaminhar` busca a mesma rota em outra origem (ex.: o iframe de homologação servido pelo servidor local).
type Resposta = { rota: string; metodo?: string; status?: number; corpo?: unknown; encaminhar?: string };
// `ambiente` acrescenta variáveis públicas do painel (window.__RUNTIME_ENV__), para telas que dependem de uma chave que o local não tem.
type Cenario = { cookies?: Record<string, string>; armazenamento?: Record<string, string>; ambiente?: Record<string, string>; respostas?: Resposta[] };
type Captura = { url: string; preparar?: string | null; acoes?: Acao[]; alvos?: Alvo[]; cenarios?: string[]; sem_login?: boolean; quadro?: string };
// `quadro` é o seletor de um iframe: as ações e os alvos passam a ser procurados dentro dele.
type Raiz = Page | FrameLocator;
const raizDe = (page: Page, quadro?: string): Raiz => (quadro ? page.frameLocator(quadro) : page);
type Figura = Extract<Bloco, { tipo: 'figura' }> & { captura?: Captura; claro?: boolean };

const SAIDA_L = 800;
const SAIDA_A = 500;

carregarEnv();
const args = process.argv.slice(2);
const slug = args.find((a) => !a.startsWith('--') && a.includes('/'));
const so = valorDe('--so');
const temaPedido = valorDe('--tema');
const idioma = valorDe('--idioma') ?? 'pt';

function valorDe(flag: string): string | null {
  const i = args.indexOf(flag);
  return i >= 0 ? (args[i + 1] ?? null) : null;
}

if (!slug) {
  console.error('Uso: yarn capturar <area/guia> [--so N] [--tema dark|light]');
  process.exit(1);
}

const candidatos = [path.join(RAIZ, 'guias', 'rascunho', idioma, `${slug}.yml`), path.join(RAIZ, 'guias', idioma, `${slug}.yml`)];
const arquivo = candidatos.find((c) => existsSync(c));
if (!arquivo) {
  console.error(`Não achei o guia ${slug} em guias/rascunho/${idioma} nem em guias/${idioma}.`);
  process.exit(1);
}

const guia = parse(readFileSync(arquivo, 'utf8')) as Guia;

function figuras(blocos: Bloco[], saida: Figura[] = []): Figura[] {
  for (const b of blocos) {
    if (b.tipo === 'figura') saida.push(b as Figura);
    if (b.tipo === 'passos') b.itens.forEach((p) => figuras(p.blocos, saida));
  }
  return saida;
}

const todas = guia.secoes.flatMap((s) => figuras(s.blocos));
const grupos = new Map<string, Figura[]>();
for (const f of todas) {
  if (so && !f.imagem.endsWith(`/${so}`)) continue;
  grupos.set(f.imagem, [...(grupos.get(f.imagem) ?? []), f]);
}
if (grupos.size === 0) {
  console.error('Nenhuma figura para capturar neste guia.');
  process.exit(1);
}

/**
 * Cenário de dados fictícios (cenarios/<nome>.yml): cookies, localStorage (`armazenamento`) e respostas prontas para rotas da API.
 * Serve para telas que dependem de serviço externo ou de um estado difícil de montar em local.
 * A rota casa por trecho da URL; a última resposta que casa ganha (dentro do arquivo e entre cenários).
 */
function carregarCenarios(nomes: string[] = []): Cenario {
  const junto: Cenario = { cookies: {}, armazenamento: {}, ambiente: {}, respostas: [] };
  for (const nome of nomes) {
    const c = parse(readFileSync(path.join(RAIZ, 'cenarios', `${nome}.yml`), 'utf8')) as Cenario;
    Object.assign(junto.cookies!, c.cookies ?? {});
    Object.assign(junto.armazenamento!, c.armazenamento ?? {});
    Object.assign(junto.ambiente!, c.ambiente ?? {});
    junto.respostas!.push(...(c.respostas ?? []));
  }
  return junto;
}

/**
 * Serve a rota por outra origem. Se o caminho veio com barra dupla (erro do endereço local do iframe),
 * a página recebe um script que corrige o endereço antes de o aplicativo dela ler a rota.
 * (Redirecionar não serve: o pedido redirecionado não passa mais por aqui.)
 */
async function encaminhar(rota: Route, origem: string): Promise<void> {
  const url = new URL(rota.request().url());
  const caminho = url.pathname.replace(/\/{2,}/g, '/');
  try {
    const resposta = await rota.fetch({ url: origem + caminho + url.search });
    if (caminho === url.pathname || rota.request().resourceType() !== 'document') {
      await rota.fulfill({ response: resposta });
      return;
    }
    const corrige = `<script>history.replaceState(null, '', ${JSON.stringify(caminho)} + location.search + location.hash)</script>`;
    await rota.fulfill({ response: resposta, body: (await resposta.text()).replace(/<head[^>]*>/i, (cabeca) => cabeca + corrige) });
  } catch {
    await rota.abort().catch(() => {});
  }
}

function localizar(page: Raiz, alvo: { texto?: string; papel?: string; seletor?: string | null }): Locator {
  if (alvo.seletor) return page.locator(alvo.seletor).first();
  const nome = alvo.texto ?? '';
  switch (alvo.papel) {
    case 'button':
      return page.getByRole('button', { name: nome }).first();
    case 'link':
      return page.getByRole('link', { name: nome }).first();
    case 'tab':
      return page.getByRole('tab', { name: nome }).or(page.getByRole('link', { name: nome })).or(page.getByRole('button', { name: nome })).first();
    case 'field':
      return page.getByLabel(nome).or(page.getByPlaceholder(nome)).first();
    default:
      return page.getByText(nome, { exact: false }).first();
  }
}

async function executar(pagina: Page, acoes: Acao[], quadro?: string): Promise<void> {
  const page = raizDe(pagina, quadro);
  for (const acao of acoes) {
    if (acao.clicar) {
      const alvo = acao.seletor
        ? page.locator(acao.seletor).first()
        : page.getByRole('button', { name: acao.clicar }).or(page.getByRole('link', { name: acao.clicar })).or(page.getByRole('tab', { name: acao.clicar })).or(page.getByText(acao.clicar, { exact: true })).first();
      await alvo.click({ timeout: 20_000 });
    } else if (acao.preencher) {
      const campo = acao.seletor ? page.locator(acao.seletor).first() : page.getByLabel(acao.preencher).or(page.getByPlaceholder(acao.preencher)).first();
      await campo.fill(acao.valor ?? '', { timeout: 20_000 });
    } else if (acao.esperar) {
      await page.getByText(acao.esperar, { exact: false }).first().waitFor({ state: 'visible', timeout: 30_000 });
    } else if (acao.rolar) {
      await (acao.seletor ? page.locator(acao.seletor).first() : page.getByText(acao.rolar, { exact: false }).first()).scrollIntoViewIfNeeded({ timeout: 20_000 });
    }
    await pagina.waitForTimeout(acao.pausa ?? 400);
  }
}

function pct(valor: number, total: number): number {
  return Math.round((valor / total) * 10000) / 100;
}

/** Reduz o print de 1440x900 para 800x500 em JPEG usando o próprio navegador (sem dependência de imagem). */
async function reduzir(contexto: BrowserContext, png: Buffer): Promise<Buffer> {
  const pagina = await contexto.newPage();
  const dataUrl = await pagina.evaluate(
    async ({ base64, largura, altura }) => {
      const imagem = new Image();
      imagem.src = `data:image/png;base64,${base64}`;
      await imagem.decode();
      const canvas = document.createElement('canvas');
      canvas.width = largura;
      canvas.height = altura;
      const ctx = canvas.getContext('2d')!;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(imagem, 0, 0, largura, altura);
      return canvas.toDataURL('image/jpeg', 0.88);
    },
    { base64: png.toString('base64'), largura: SAIDA_L, altura: SAIDA_A },
  );
  await pagina.close();
  return Buffer.from(dataUrl.split(',')[1], 'base64');
}

const temas = temaPedido ? [temaPedido] : ['dark', 'light'];
const navegador = await abrirNavegador();
const problemas: string[] = [];

try {
  await garantirLogin(navegador);

  for (const tema of temas) {
    const contexto = await navegador.newContext({
      storageState: ESTADO,
      viewport: { width: LARGURA, height: ALTURA },
      colorScheme: tema === 'light' ? 'light' : 'dark',
      locale: 'pt-BR',
    });
    await limparAmbiente(contexto);
    await contexto.addCookies([{ name: 'tm_theme', value: tema, url: baseUrl() }]);
    const paginaPadrao = await contexto.newPage();

    for (const [imagem, grupo] of grupos) {
      const pedido = grupo.find((f) => f.captura)?.captura;
      if (!pedido?.url) {
        problemas.push(`${imagem}: figura sem pedido de captura (captura.url).`);
        continue;
      }

      // Print com cenário fictício ou sem login usa um contexto só dele, para não sujar os outros.
      const cenario = carregarCenarios(pedido.cenarios);
      const proprio = pedido.sem_login || (pedido.cenarios?.length ?? 0) > 0;
      const ctx = proprio
        ? await navegador.newContext({
            storageState: pedido.sem_login ? undefined : ESTADO,
            viewport: { width: LARGURA, height: ALTURA },
            colorScheme: tema === 'light' ? 'light' : 'dark',
            locale: 'pt-BR',
          })
        : contexto;
      if (proprio) {
        await limparAmbiente(ctx);
        await ctx.addCookies([
          { name: 'tm_theme', value: tema, url: baseUrl() },
          ...Object.entries(cenario.cookies ?? {}).map(([name, value]) => ({ name, value, url: baseUrl() })),
        ]);
        // `armazenamento` grava chaves no localStorage antes de a página carregar.
        await ctx.addInitScript((itens) => {
          for (const [chave, valor] of Object.entries(itens)) localStorage.setItem(chave, valor);
        }, cenario.armazenamento ?? {});
        if (Object.keys(cenario.ambiente ?? {}).length) {
          // O painel grava window.__RUNTIME_ENV__ ao carregar; aqui as chaves do cenário entram por cima.
          await ctx.addInitScript((extras) => {
            let valor: Record<string, string> = { ...extras };
            Object.defineProperty(window, '__RUNTIME_ENV__', {
              configurable: true,
              get: () => valor,
              set: (novo) => {
                valor = { ...novo, ...extras };
              },
            });
          }, cenario.ambiente ?? {});
        }
        for (const r of cenario.respostas ?? []) {
          await ctx.route(
            (url) => url.href.includes(r.rota),
            (rota) =>
              !r.metodo || rota.request().method() === r.metodo.toUpperCase()
                ? r.encaminhar
                  ? encaminhar(rota, r.encaminhar)
                  : rota.fulfill({ status: r.status ?? 200, json: r.corpo ?? {} })
                : rota.fallback(),
          );
        }
      }
      const page = proprio ? await ctx.newPage() : paginaPadrao;

      try {
        await page.goto((/^https?:/.test(pedido.url) ? "" : baseUrl()) + pedido.url, { waitUntil: 'domcontentloaded', timeout: 180_000 });
        await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
        await executar(page, grupo.find((f) => f.captura?.acoes?.length)?.captura?.acoes ?? [], pedido.quadro);

        const primeiro = grupo.flatMap((f) => f.captura?.alvos ?? [])[0];
        if (primeiro) await localizar(raizDe(page, pedido.quadro), primeiro).scrollIntoViewIfNeeded({ timeout: 20_000 }).catch(() => {});
        // Longe do menu lateral (ele abre ao passar o mouse) e de qualquer botão.
        await page.mouse.move(LARGURA / 2, 2);
        await page.waitForTimeout(600);

        for (const figura of grupo) {
          const marcas: Marca[] = [];
          for (const alvo of figura.captura?.alvos ?? []) {
            const caixa = await localizar(raizDe(page, figura.captura?.quadro ?? pedido.quadro), alvo).boundingBox({ timeout: 15_000 }).catch(() => null);
            if (!caixa || caixa.y + caixa.height < 0 || caixa.y > ALTURA) {
              problemas.push(`${imagem} (${tema}): não achei na tela o alvo ${alvo.letra} "${alvo.texto ?? alvo.seletor}".`);
              continue;
            }
            const folga = alvo.folga ?? 6;
            const x = Math.max(0, caixa.x - folga);
            const y = Math.max(0, caixa.y - folga);
            marcas.push({
              letra: alvo.letra,
              esquerda: pct(x, LARGURA),
              topo: pct(y, ALTURA),
              largura: pct(Math.min(LARGURA - x, caixa.width + folga * 2), LARGURA),
              altura: pct(Math.min(ALTURA - y, caixa.height + folga * 2), ALTURA),
            });
          }
          // As marcas vêm do tema escuro (o principal); o claro só confere se os alvos existem.
          if (tema === temas[0]) figura.marcas = marcas;
        }

        const jpg = await reduzir(ctx, await page.screenshot({ type: 'png' }));
        const destino = path.join(RAIZ, 'img', `${imagem}.${idioma}${tema === 'light' ? '.claro' : ''}.jpg`);
        mkdirSync(path.dirname(destino), { recursive: true });
        writeFileSync(destino, jpg);
        for (const figura of grupo) {
          figura.formato = 'jpg';
          figura.largura = SAIDA_L;
          figura.altura = SAIDA_A;
          if (tema === 'light') figura.claro = true;
        }
        console.log(`ok  ${path.relative(RAIZ, destino)}`);
      } catch (erro) {
        problemas.push(`${imagem} (${tema}): ${(erro as Error).message.split('\n')[0]}`);
      } finally {
        if (proprio) await ctx.close();
      }
    }
    await contexto.close();
  }
} finally {
  await navegador.close();
}

writeFileSync(arquivo, stringify(guia, { lineWidth: 0 }));
console.log(`Marcas gravadas em ${path.relative(RAIZ, arquivo)}.`);
if (problemas.length) {
  console.log(`\n${problemas.length} ponto(s) para conferir:`);
  for (const p of problemas) console.log(`  ${p}`);
  process.exit(1);
}
