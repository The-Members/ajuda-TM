/**
 * Importa a central de ajuda estática (o site que a equipe de atendimento escreve em HTML)
 * para o formato estruturado do ajuda-TM: um YAML por guia, mais `central.yml` com as áreas.
 *
 *   yarn importar <pasta-do-site> [--idioma pt] [--sem-imagens]
 *
 * O texto não é reescrito: cada passo, marca, legenda, aviso e dúvida do HTML vira um bloco.
 * No fim, o script confere guia por guia se nada ficou para trás e grava o relatório em
 * `saida/importar/relatorio.json`. Qualquer diferença faz o comando sair com erro.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse as parseHtml, type HTMLElement, type Node } from 'node-html-parser';
import { stringify } from 'yaml';
import { RAIZ } from './lib/comum.ts';
import type { Bloco, Guia, Marca, Passo } from './lib/guia.ts';

const args = process.argv.slice(2);
const origem = args.find((a) => !a.startsWith('--'));
const idioma = valorDe('--idioma') ?? 'pt';
const semImagens = args.includes('--sem-imagens');

if (!origem || !existsSync(origem)) {
  console.error('Uso: yarn importar <pasta-do-site> [--idioma pt] [--sem-imagens]');
  process.exit(1);
}

function valorDe(flag: string): string | null {
  const i = args.indexOf(flag);
  return i >= 0 ? (args[i + 1] ?? null) : null;
}

/** Pasta do idioma dentro do site: português fica na raiz, os outros em `en/` e `es/`. */
const raizIdioma = idioma === 'pt' ? origem : path.join(origem, idioma);
const AREAS_IGNORADAS = new Set(['assets', 'img', 'en', 'es']);

interface ItemBusca {
  title: string;
  path: string;
  category: string;
  summary: string;
  keywords?: string[];
}

const busca = JSON.parse(readFileSync(path.join(origem, 'assets', `search.${idioma}.json`), 'utf8')) as ItemBusca[];
const buscaPorCaminho = new Map(busca.map((item) => [item.path.replace(/^(en|es)\//, ''), item]));

// ---------------------------------------------------------------------------------------------
// HTML para blocos
// ---------------------------------------------------------------------------------------------

function ehElemento(no: Node): no is HTMLElement {
  return no.nodeType === 1;
}

function filhos(el: HTMLElement): HTMLElement[] {
  return el.childNodes.filter(ehElemento);
}

function tem(el: HTMLElement, classe: string): boolean {
  return el.classList.contains(classe);
}

/** Converte um link relativo do site em referência interna: `guia:area/slug`, `area:slug` ou `central:`. */
function reescreverHref(href: string, areaAtual: string): string {
  if (/^(https?:|mailto:|tel:|#)/.test(href)) return href;
  const [caminho, ancora] = href.split('#');
  const partes = path.posix.normalize(path.posix.join(areaAtual, caminho)).split('/').filter(Boolean);
  const sufixo = ancora ? `#${ancora}` : '';
  if (partes.length === 1 && partes[0] === 'index.html') return 'central:';
  if (partes.length === 2 && partes[1] === 'index.html') return `area:${partes[0]}`;
  if (partes.length === 2 && partes[1].endsWith('.html')) return `guia:${partes[0]}/${partes[1].replace(/\.html$/, '')}${sufixo}`;
  throw new Error(`Link que não sei converter: ${href} (em ${areaAtual})`);
}

function limparHtml(html: string, area: string): string {
  return html
    .replace(/href="([^"]*)"/g, (_, href: string) => `href="${reescreverHref(href, area)}"`)
    .replace(/\s*\n\s*/g, ' ')
    .trim();
}

function figura(el: HTMLElement, area: string): Bloco {
  const img = el.querySelector('.shot img');
  if (!img) throw new Error('Figura sem imagem.');
  const src = img.getAttribute('src') ?? '';
  const casou = src.match(/img\/(.+)\.(pt|en|es)\.(jpg|png|webp)$/);
  if (!casou) throw new Error(`Imagem fora do padrão: ${src}`);
  const marcas: Marca[] = el.querySelectorAll('.shot .mark').map((marca) => {
    const estilo = marca.getAttribute('style') ?? '';
    const pct = (nome: string): number => {
      const valor = estilo.match(new RegExp(`${nome}:\\s*([\\d.]+)%`));
      if (!valor) throw new Error(`Marca sem ${nome}: ${estilo}`);
      return Number(valor[1]);
    };
    return { letra: marca.text.trim(), esquerda: pct('left'), topo: pct('top'), largura: pct('width'), altura: pct('height') };
  });
  const legenda = el.querySelectorAll('.legend > li').map((li) => ({
    letra: li.querySelector('b')?.text.trim() ?? '',
    html: limparHtml(li.querySelector('span')?.innerHTML ?? '', area),
  }));
  return {
    tipo: 'figura',
    imagem: casou[1],
    formato: casou[3],
    alt: img.getAttribute('alt') ?? '',
    largura: Number(img.getAttribute('width') ?? 800),
    altura: Number(img.getAttribute('height') ?? 500),
    marcas,
    legenda,
  };
}

function tabela(el: HTMLElement, area: string): Bloco {
  const celulas = (linha: HTMLElement): string[] => filhos(linha).map((c) => limparHtml(c.innerHTML, area));
  return {
    tipo: 'tabela',
    cabecalho: el.querySelectorAll('thead tr').flatMap(celulas),
    linhas: el.querySelectorAll('tbody tr').map(celulas),
  };
}

function estado(el: HTMLElement, area: string): { estilo: string; titulo: string; itens: string[] } {
  const estilo = ['ok', 'warn', 'bad'].find((c) => tem(el, c)) ?? 'neutro';
  return {
    estilo,
    titulo: limparHtml(el.querySelector('p')?.innerHTML ?? '', area),
    itens: el.querySelectorAll('li').map((li) => limparHtml(li.innerHTML, area)),
  };
}

function passo(li: HTMLElement, area: string): Passo {
  const cabeca = li.querySelector('.step-head');
  if (!cabeca) throw new Error('Passo sem cabeçalho.');
  const miolo = filhos(cabeca).length === 1 ? filhos(cabeca)[0] : cabeca;
  const titulo = miolo.querySelector('h3');
  const onde = miolo.querySelector('p.where');
  const resto = filhos(miolo).filter((f) => f !== titulo && f !== onde);
  return {
    titulo: limparHtml(titulo?.innerHTML ?? '', area),
    onde: onde ? onde.text.trim() : null,
    blocos: [...blocos(resto, area), ...blocos(filhos(li).filter((f) => f !== cabeca), area)],
  };
}

function blocos(elementos: HTMLElement[], area: string): Bloco[] {
  const saida: Bloco[] = [];
  for (const el of elementos) {
    const tag = el.tagName.toLowerCase();
    if (tem(el, 'sec-head')) continue;
    if (tag === 'p') saida.push({ tipo: 'texto', html: `<p>${limparHtml(el.innerHTML, area)}</p>` });
    else if (tag === 'h3') saida.push({ tipo: 'subtitulo', html: limparHtml(el.innerHTML, area) });
    else if (tem(el, 'prose')) saida.push({ tipo: 'texto', html: limparHtml(el.innerHTML, area) });
    else if (tag === 'ol' && tem(el, 'steps')) saida.push({ tipo: 'passos', itens: filhos(el).map((li) => passo(li, area)) });
    else if (tag === 'ol' && tem(el, 'seq')) {
      saida.push({ tipo: 'sequencia', itens: filhos(el).map((li) => limparHtml((li.querySelector('div') ?? li).innerHTML, area)) });
    } else if (tag === 'ul' || tag === 'ol') {
      saida.push({ tipo: 'lista', ordenada: tag === 'ol', itens: filhos(el).map((li) => limparHtml(li.innerHTML, area)) });
    } else if (tem(el, 'callout')) {
      const estilo = ['info', 'warn', 'done', 'timer'].find((c) => tem(el, c)) ?? 'info';
      saida.push({ tipo: 'aviso', estilo, html: limparHtml(el.innerHTML, area) });
    } else if (tem(el, 'faq')) {
      saida.push({
        tipo: 'duvidas',
        itens: el.querySelectorAll('details').map((d) => ({
          pergunta: limparHtml(d.querySelector('summary')?.innerHTML ?? '', area),
          html: limparHtml(d.querySelector('.details-body')?.innerHTML ?? '', area),
        })),
      });
    } else if (tag === 'details') {
      saida.push({
        tipo: 'detalhe',
        titulo: limparHtml(el.querySelector('summary')?.innerHTML ?? '', area),
        html: limparHtml(el.querySelector('.details-body')?.innerHTML ?? '', area),
      });
    } else if (tag === 'figure') saida.push(figura(el, area));
    else if (tem(el, 'table-wrap') || tag === 'table') saida.push(tabela(el, area));
    else if (tem(el, 'pillars')) {
      saida.push({
        tipo: 'pilares',
        itens: filhos(el).map((p) => ({
          titulo: limparHtml(p.querySelector('h3')?.innerHTML ?? '', area),
          html: limparHtml(filhos(p).filter((f) => f.tagName.toLowerCase() !== 'h3').map((f) => f.outerHTML).join(''), area),
        })),
      });
    } else if (tem(el, 'states')) saida.push({ tipo: 'estados', itens: filhos(el).map((s) => estado(s, area)) });
    else if (tem(el, 'state')) saida.push({ tipo: 'estados', itens: [estado(el, area)] });
    else throw new Error(`Elemento que não sei converter: <${tag} class="${el.getAttribute('class') ?? ''}">`);
  }
  return saida;
}

// ---------------------------------------------------------------------------------------------
// Página para guia
// ---------------------------------------------------------------------------------------------

function dataIso(doc: HTMLElement): string | null {
  const casou = doc.querySelector('.page-foot')?.text.match(/(\d{2})\/(\d{2})\/(\d{4})/);
  return casou ? `${casou[3]}-${casou[2]}-${casou[1]}` : null;
}

function lerGuia(area: string, arquivo: string): { guia: Guia; doc: HTMLElement } {
  const slug = `${area}/${arquivo.replace(/\.html$/, '')}`;
  const doc = parseHtml(readFileSync(path.join(raizIdioma, area, arquivo), 'utf8'));
  const item = buscaPorCaminho.get(`${area}/${arquivo}`);
  const secoes = doc.querySelectorAll('main > section');
  const relacionadosEl = secoes.find((s) => s.id === 'relacionados');
  const guia: Guia = {
    slug,
    area,
    idioma,
    titulo: doc.querySelector('.hero h1')?.text.trim() ?? '',
    resumo: doc.querySelector('.hero .lead')?.text.trim() ?? '',
    resumo_busca: item?.summary ?? null,
    palavras_chave: item?.keywords ?? [],
    fatos: doc.querySelectorAll('.hero .facts .fact').map((f) => limparHtml(f.innerHTML, area)),
    atualizado_em: dataIso(doc),
    secoes: secoes
      .filter((s) => s !== relacionadosEl)
      .map((s) => {
        const cabeca = s.querySelector('.sec-head');
        return {
          id: s.id,
          rotulo: cabeca?.querySelector('.eyebrow')?.text.trim() ?? null,
          titulo: cabeca?.querySelector('h2')?.text.trim() ?? '',
          nota: cabeca?.querySelector('p') ? limparHtml(cabeca.querySelector('p')!.innerHTML, area) : null,
          blocos: blocos(filhos(s), area),
        };
      }),
    relacionados: (relacionadosEl?.querySelectorAll('.guides a') ?? []).map((a) =>
      reescreverHref(a.getAttribute('href') ?? '', area).replace(/^guia:/, ''),
    ),
  };
  return { guia, doc };
}

// ---------------------------------------------------------------------------------------------
// Conferência: nada do HTML pode ficar para trás
// ---------------------------------------------------------------------------------------------

function semTags(html: string): string {
  return html.replace(/<[^>]+>/g, ' ');
}

function textoDosBlocos(lista: Bloco[]): string {
  const partes: string[] = [];
  for (const b of lista) {
    if (b.tipo === 'texto' || b.tipo === 'subtitulo' || b.tipo === 'aviso') partes.push(semTags(b.html));
    else if (b.tipo === 'lista' || b.tipo === 'sequencia') partes.push(...b.itens.map(semTags));
    else if (b.tipo === 'passos') for (const p of b.itens) partes.push(semTags(p.titulo), p.onde ?? '', textoDosBlocos(p.blocos));
    else if (b.tipo === 'duvidas') for (const d of b.itens) partes.push(semTags(d.pergunta), semTags(d.html));
    else if (b.tipo === 'detalhe') partes.push(semTags(b.titulo), semTags(b.html));
    else if (b.tipo === 'figura') partes.push(...b.marcas.map((m) => m.letra), ...b.legenda.flatMap((l) => [l.letra, semTags(l.html)]));
    else if (b.tipo === 'tabela') partes.push(...b.cabecalho.map(semTags), ...b.linhas.flat().map(semTags));
    else if (b.tipo === 'pilares') for (const p of b.itens) partes.push(semTags(p.titulo), semTags(p.html));
    else if (b.tipo === 'estados') for (const e of b.itens) partes.push(semTags(e.titulo), ...e.itens.map(semTags));
  }
  return partes.join(' ');
}

/** Só letras e números, em ordem: ignora espaços e pontuação, que mudam com a quebra das tags. */
function letras(texto: string): string {
  return texto
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/[^p{L}p{N}]/gu, '')
    .split('')
    .sort()
    .join('');
}

function contar(lista: Bloco[], tipo: string): number {
  let total = 0;
  for (const b of lista) {
    if (b.tipo === tipo) total += tipo === 'passos' || tipo === 'duvidas' ? (b as { itens: unknown[] }).itens.length : 1;
    if (b.tipo === 'passos') for (const p of b.itens) total += contar(p.blocos, tipo);
  }
  return total;
}

function conferir(guia: Guia, doc: HTMLElement): string[] {
  const erros: string[] = [];
  const todos = guia.secoes.flatMap((s) => s.blocos);
  const figuras: Bloco[] = [];
  const juntar = (lista: Bloco[]): void => {
    for (const b of lista) {
      if (b.tipo === 'figura') figuras.push(b);
      if (b.tipo === 'passos') b.itens.forEach((p) => juntar(p.blocos));
    }
  };
  juntar(todos);
  const esperado: Array<[string, number, number]> = [
    ['passos', doc.querySelectorAll('main li.step').length, contar(todos, 'passos')],
    ['figuras', doc.querySelectorAll('main figure').length, figuras.length],
    ['marcas', doc.querySelectorAll('main .mark').length, figuras.reduce((n, f) => n + (f.tipo === 'figura' ? f.marcas.length : 0), 0)],
    ['legendas', doc.querySelectorAll('main .legend > li').length, figuras.reduce((n, f) => n + (f.tipo === 'figura' ? f.legenda.length : 0), 0)],
    ['avisos', doc.querySelectorAll('main .callout').length, contar(todos, 'aviso')],
    ['dúvidas', doc.querySelectorAll('main .faq details').length, contar(todos, 'duvidas')],
  ];
  for (const [nome, noHtml, noGuia] of esperado) if (noHtml !== noGuia) erros.push(`${nome}: ${noHtml} no HTML, ${noGuia} no guia`);

  const original = doc
    .querySelectorAll('main > section')
    .filter((s) => s.id !== 'relacionados')
    .map((s) => s.text)
    .join(' ');
  const gerado = guia.secoes.map((s) => [s.rotulo ?? '', s.titulo, semTags(s.nota ?? ''), textoDosBlocos(s.blocos)].join(' ')).join(' ');
  const a = letras(original);
  const b = letras(gerado);
  if (a !== b) erros.push(`texto diferente (${a.length} letras no HTML, ${b.length} no guia)`);
  if (!guia.titulo) erros.push('sem título');
  if (!buscaPorCaminho.has(`${guia.slug}.html`)) erros.push('fora do índice de busca');
  return erros;
}

// ---------------------------------------------------------------------------------------------
// Execução
// ---------------------------------------------------------------------------------------------

const pastaGuias = path.join(RAIZ, 'guias', idioma);
rmSync(pastaGuias, { recursive: true, force: true });

const inicio = parseHtml(readFileSync(path.join(raizIdioma, 'index.html'), 'utf8'));
const areas = inicio.querySelectorAll('.cats a.cat').map((a) => {
  const slug = (a.getAttribute('href') ?? '').replace(/^\.\//, '').replace(/\/index\.html$/, '');
  const indice = parseHtml(readFileSync(path.join(raizIdioma, slug, 'index.html'), 'utf8'));
  return {
    slug,
    rotulo: a.querySelector('.eyebrow')?.text.trim() ?? null,
    titulo: a.querySelector('h3')?.text.trim() ?? '',
    descricao: a.querySelector('p')?.text.trim() ?? '',
    onde: indice.querySelector('.hero .facts .mono')?.text.trim() ?? null,
    guias: indice.querySelectorAll('.guides a').map((g) => reescreverHref(g.getAttribute('href') ?? '', slug).replace(/^guia:/, '')),
  };
});

const relatorio: Array<{ slug: string; passos: number; figuras: number; erros: string[] }> = [];
const imagens = new Set<string>();
let total = 0;

for (const area of readdirSync(raizIdioma, { withFileTypes: true })) {
  if (!area.isDirectory() || AREAS_IGNORADAS.has(area.name)) continue;
  for (const arquivo of readdirSync(path.join(raizIdioma, area.name))) {
    if (!arquivo.endsWith('.html') || arquivo === 'index.html') continue;
    const { guia, doc } = lerGuia(area.name, arquivo);
    const erros = conferir(guia, doc);
    const todos = guia.secoes.flatMap((s) => s.blocos);
    const registrar = (lista: Bloco[]): void => {
      for (const b of lista) {
        if (b.tipo === 'figura') imagens.add(`${b.imagem}.${idioma}.${b.formato}`);
        if (b.tipo === 'passos') b.itens.forEach((p) => registrar(p.blocos));
      }
    };
    registrar(todos);
    const destino = path.join(pastaGuias, `${guia.slug}.yml`);
    mkdirSync(path.dirname(destino), { recursive: true });
    writeFileSync(destino, stringify(guia, { lineWidth: 0 }));
    relatorio.push({ slug: guia.slug, passos: contar(todos, 'passos'), figuras: [...imagens].length, erros });
    total += 1;
  }
}

const listados = new Set(areas.flatMap((a) => a.guias));
for (const item of relatorio) if (!listados.has(item.slug)) item.erros.push('fora do índice da área');

const central = {
  idioma,
  comece_por_aqui: inicio.querySelectorAll('#comece .seq a').map((a) => reescreverHref(a.getAttribute('href') ?? '', '').replace(/^guia:/, '')),
  areas,
};
writeFileSync(path.join(pastaGuias, 'central.yml'), stringify(central, { lineWidth: 0 }));

let copiadas = 0;
const faltando: string[] = [];
if (!semImagens) {
  for (const imagem of imagens) {
    const de = path.join(origem, 'img', imagem);
    const para = path.join(RAIZ, 'img', imagem);
    if (!existsSync(de)) {
      faltando.push(imagem);
      continue;
    }
    mkdirSync(path.dirname(para), { recursive: true });
    copyFileSync(de, para);
    copiadas += 1;
  }
}

const comErro = relatorio.filter((r) => r.erros.length > 0);
const pastaRelatorio = path.join(RAIZ, 'saida', 'importar');
mkdirSync(pastaRelatorio, { recursive: true });
writeFileSync(
  path.join(pastaRelatorio, `relatorio.${idioma}.json`),
  JSON.stringify({ idioma, guias: total, areas: areas.length, imagens: imagens.size, copiadas, faltando, com_erro: comErro }, null, 2),
);

console.log(`${total} guias em ${areas.length} áreas (${idioma}). ${imagens.size} prints, ${copiadas} copiados.`);
if (faltando.length) console.log(`Prints que o guia usa e não existem no site: ${faltando.length} (${faltando.slice(0, 5).join(', ')})`);
if (comErro.length) {
  console.log(`\n${comErro.length} guia(s) com diferença:`);
  for (const r of comErro) console.log(`  ${r.slug}: ${r.erros.join(' | ')}`);
  process.exit(1);
}
console.log('Conferência: todo passo, marca, legenda, aviso, dúvida e texto do HTML está no guia.');
