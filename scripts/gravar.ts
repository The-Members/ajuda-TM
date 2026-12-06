/**
 * Roda o roteiro de uma tela no painel local e grava a tela em 1440x900.
 *
 *   yarn gravar criar-curso
 *
 * Saída em saida/<slug>/: gravacao.webm e tempos.json (início e fim de cada passo, cliques e destaques).
 * Se `yarn narrar` já rodou, cada passo dura o tempo real da fala; senão usa a estimativa.
 * AJUDA_VER_NAVEGADOR=1 mostra o navegador enquanto grava.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { BrowserContext, Locator, Page } from 'playwright';
import { carregarEnv, exigirSlug, pastaSaida, pastaTela } from './lib/comum.ts';
import { estimarFala, falaDe, type Clique, type Destaque, type Ferramentas, type Narracao, type Roteiro, type TempoPasso, type Tempos } from './lib/roteiro.ts';
import { ALTURA, ESTADO, LARGURA, abrirNavegador, aplicarTema, baseUrl, garantirLogin, limparAmbiente, tenantDaSessao } from './lib/sessao.ts';

carregarEnv();
const slug = exigirSlug();
const roteiro: Roteiro = (await import(pathToFileURL(path.join(pastaTela(slug), 'roteiro.ts')).href)).default;
const saida = pastaSaida(slug);
mkdirSync(saida, { recursive: true });

const arquivoNarracao = path.join(saida, 'narracao.json');
const narracao: Narracao | null = existsSync(arquivoNarracao) ? JSON.parse(readFileSync(arquivoNarracao, 'utf8')) : null;
function duracaoDaFala(id: string, variante: 'curto' | 'longo', texto: string | null): number {
  if (!texto) return 0;
  const pronta = narracao?.[variante].find(f => f.id === id && f.texto === texto);
  return pronta?.duracao_s ?? estimarFala(texto);
}

/** Cursor desenhado na página: a gravação do Playwright não mostra o ponteiro do sistema. */
const CURSOR = `(() => {
  const criar = () => {
    if (document.getElementById('__ajuda_cursor')) return;
    const c = document.createElement('div');
    c.id = '__ajuda_cursor';
    c.innerHTML = '<svg width="22" height="22" viewBox="0 0 22 22"><path d="M3 2l14 8-6.2 1.6L8 18z" fill="#0B0B13" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg>';
    c.style.cssText = 'position:fixed;left:0;top:0;z-index:2147483647;pointer-events:none;transform:translate(-100px,-100px);will-change:transform';
    document.documentElement.appendChild(c);
    window.addEventListener('mousemove', e => { c.style.transform = 'translate(' + (e.clientX - 3) + 'px,' + (e.clientY - 2) + 'px)'; }, true);
  };
  if (document.documentElement) criar();
  document.addEventListener('DOMContentLoaded', criar);
})()`;

const navegador = await abrirNavegador();
let codigoDeSaida = 0;
try {
  await garantirLogin(navegador);

  const memoria: Record<string, string> = {};
  const cliques: Clique[] = [];
  const destaques: Destaque[] = [];
  let t0 = 0;
  const agora = () => (Date.now() - t0) / 1000;

  function ferramentas(page: Page, tenant: string, gravando: boolean): Ferramentas {
    let mouse = { x: LARGURA / 2, y: ALTURA / 2 };
    const esperar = (ms: number) => page.waitForTimeout(ms);
    async function centro(alvo: Locator) {
      await alvo.first().waitFor({ state: 'visible', timeout: 30_000 });
      await alvo.first().scrollIntoViewIfNeeded();
      await esperar(gravando ? 250 : 0);
      const caixa = await alvo.first().boundingBox();
      if (!caixa) throw new Error('Elemento sem posição na tela.');
      return { caixa, x: caixa.x + caixa.width / 2, y: caixa.y + caixa.height / 2 };
    }
    async function mover(x: number, y: number) {
      if (!gravando) {
        await page.mouse.move(x, y);
      } else {
        // Movimento em curva suave (cerca de meio segundo), para o olho acompanhar.
        const quadros = 28;
        for (let i = 1; i <= quadros; i++) {
          const p = i / quadros;
          const suave = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
          await page.mouse.move(mouse.x + (x - mouse.x) * suave, mouse.y + (y - mouse.y) * suave);
          await esperar(16);
        }
      }
      mouse = { x, y };
    }
    return {
      page,
      base: baseUrl(),
      tenant,
      memoria,
      esperar,
      async apontar(alvo) {
        const { x, y } = await centro(alvo);
        await mover(x, y);
      },
      async clicar(alvo, opcoes) {
        const { x, y } = await centro(alvo);
        await mover(x, y);
        await esperar(gravando ? 220 : 0);
        if (gravando) cliques.push({ t: agora(), x, y, zoom: opcoes?.zoom !== false });
        await page.mouse.click(x, y);
        await esperar(gravando ? 350 : 0);
      },
      async digitar(alvo, texto) {
        const { x, y } = await centro(alvo);
        await mover(x, y);
        if (gravando) cliques.push({ t: agora(), x, y, zoom: true });
        await alvo.first().click();
        await alvo.first().fill('');
        await page.keyboard.type(texto, { delay: gravando ? 55 : 0 });
        await esperar(gravando ? 300 : 0);
      },
      async destacar(alvo, segundos = 2.5) {
        const { caixa } = await centro(alvo);
        if (gravando) destaques.push({ t: agora(), dur: segundos, x: caixa.x, y: caixa.y, w: caixa.width, h: caixa.height });
      },
    };
  }

  async function contexto(gravar: boolean): Promise<BrowserContext> {
    const ctx = await navegador.newContext({
      storageState: ESTADO,
      viewport: { width: LARGURA, height: ALTURA },
      locale: 'pt-BR',
      timezoneId: 'America/Sao_Paulo',
      reducedMotion: 'no-preference',
      ...(gravar ? { recordVideo: { dir: path.join(saida, '_bruto'), size: { width: LARGURA, height: ALTURA } } } : {}),
    });
    await limparAmbiente(ctx);
    await aplicarTema(ctx);
    if (gravar) await ctx.addInitScript(CURSOR);
    return ctx;
  }

  let tenant = '';
  if (roteiro.preparar) {
    const ctx = await contexto(false);
    tenant = await tenantDaSessao(ctx);
    await roteiro.preparar(ferramentas(await ctx.newPage(), tenant, false));
    await ctx.close();
  }

  rmSync(path.join(saida, '_bruto'), { recursive: true, force: true });
  const ctx = await contexto(true);
  tenant ||= await tenantDaSessao(ctx);
  t0 = Date.now();
  const page = await ctx.newPage();
  const f = ferramentas(page, tenant, true);
  const passos: TempoPasso[] = [];
  let erro: unknown = null;
  try {
    await page.goto(baseUrl() + roteiro.inicio({ tenant, memoria }), { waitUntil: 'domcontentloaded', timeout: 180_000 });
    await page.waitForLoadState('networkidle', { timeout: 60_000 }).catch(() => {});
    await page.waitForTimeout(1200);
    for (const passo of roteiro.passos) {
      const inicio = agora();
      const fala = Math.max(
        duracaoDaFala(passo.id, 'longo', passo.fala),
        duracaoDaFala(passo.id, 'curto', falaDe(passo, 'curto')),
        passo.min_s ?? 0,
      );
      process.stdout.write(`  ${passo.id} ... `);
      try {
        if (passo.acao) await passo.acao(f);
      } catch (e) {
        await page.screenshot({ path: path.join(saida, `erro-${passo.id}.png`) });
        throw new Error(`Passo "${passo.id}" falhou: ${(e as Error).message.split('\n')[0]} (tela em saida/${slug}/erro-${passo.id}.png)`);
      }
      const fim_acao = agora();
      const resto = inicio + fala + 0.5 - agora();
      if (resto > 0) await page.waitForTimeout(resto * 1000);
      passos.push({ id: passo.id, inicio, fim: agora(), fim_acao });
      console.log(`${(agora() - inicio).toFixed(1)} s`);
    }
    await page.waitForTimeout(600);
  } catch (e) {
    erro = e;
  }
  const duracao_s = agora();
  const video = page.video();
  await ctx.close();
  if (video) await video.saveAs(path.join(saida, 'gravacao.webm'));
  rmSync(path.join(saida, '_bruto'), { recursive: true, force: true });

  if (roteiro.limpar) {
    const limpeza = await contexto(false);
    try {
      await roteiro.limpar(ferramentas(await limpeza.newPage(), tenant, false));
    } catch (e) {
      console.log(`AVISO: a limpeza falhou (${(e as Error).message.split('\n')[0]}). Apague na mão o que o roteiro criou.`);
    }
    await limpeza.close();
  }
  if (erro) throw erro;

  const tempos: Tempos = {
    slug,
    gravado_em: new Date().toISOString(),
    largura: LARGURA,
    altura: ALTURA,
    video: 'gravacao.webm',
    duracao_s,
    passos,
    cliques,
    destaques,
  };
  writeFileSync(path.join(saida, 'tempos.json'), JSON.stringify(tempos, null, 2) + '\n');
  console.log(`${slug}: ${duracao_s.toFixed(1)} s gravados em saida/${slug}/gravacao.webm (${passos.length} passos, ${cliques.length} cliques).`);
  if (!narracao) console.log('AVISO: gravei com duração estimada das falas. Rode `yarn narrar` antes para casar com o áudio.');
} catch (e) {
  console.error(`ERRO: ${(e as Error).message}`);
  codigoDeSaida = 1;
} finally {
  await navegador.close();
}
process.exit(codigoDeSaida);
