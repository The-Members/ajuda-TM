/**
 * Publica guias de `guias/rascunho/<idioma>` em `guias/<idioma>`, já com os prints conferidos.
 *
 *   yarn publicar financeiro/sacar financeiro/saldo-e-extrato
 *   yarn publicar financeiro            (todos os rascunhos prontos da área)
 *   yarn publicar financeiro --conferir (só diz o que falta, não mexe em nada)
 *   yarn publicar crm/funil --so-escuro  (guia vindo do material: os prints só existem no tema escuro)
 *
 * Um guia só é publicado quando todo print pedido existe em `img/` nos dois temas (escuro e claro) e toda figura com legenda tem marcas.
 * O que o comando faz: tira os pedidos de captura do guia, grava em `guias/<idioma>/<area>/<slug>.yml`,
 * inclui o guia na área em `central.yml` (na ordem de `fila.yml`), acrescenta a entrada em `guias.yml`
 * a partir do `_area.yml` do rascunho, apaga o rascunho e marca `publicado` em `fila.yml`.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parse, stringify } from 'yaml';
import { RAIZ } from './lib/comum.ts';
import type { Bloco, Guia } from './lib/guia.ts';

const AREAS: Record<string, { rotulo: string; titulo: string; descricao: string; onde: string }> = {
  financeiro: { rotulo: 'Dinheiro', titulo: 'Financeiro', descricao: 'Cadastro para receber, saldo, saque e conta bancária.', onde: 'Menu › Financeiro' },
  conta: { rotulo: 'Sua conta', titulo: 'Conta', descricao: 'Acesso, dados da conta, equipe, plano e notificações.', onde: 'Menu do perfil › Minha conta' },
  crm: { rotulo: 'Clientes', titulo: 'CRM', descricao: 'Funis, negócios e atendimento dos seus contatos.', onde: 'Menu › CRM' },
  'agentes-ia': { rotulo: 'Automação', titulo: 'Agentes de IA', descricao: 'Agentes que atendem e vendem por você.', onde: 'Menu › Agentes de IA' },
  mcp: { rotulo: 'Construir com IA', titulo: 'MCP', descricao: 'Conecte o Claude, o ChatGPT e outros apps de IA à sua plataforma.', onde: 'Menu › MCP' },
  integracoes: { rotulo: 'Conexões', titulo: 'Integrações', descricao: 'Ligue a The Members a outras plataformas de venda, vídeo e domínio.', onde: 'Menu › Plataformas › Ferramentas' },
  telas: { rotulo: 'Tours', titulo: 'Tours das telas', descricao: 'Um passeio curto por cada tela do painel: o que é, o que cada parte mostra e o que dá para fazer ali.', onde: 'Botão Tour, ao lado do título de cada tela' },
  comprador: { rotulo: 'Quem comprou', titulo: 'Comprador', descricao: 'Acesso à compra, cancelamento e reembolso.', onde: 'Rodapé do checkout' },
};

const args = process.argv.slice(2);
const conferir = args.includes('--conferir');
const soEscuro = args.includes('--so-escuro');
const idioma = 'pt';
const pedidos = args.filter((a) => !a.startsWith('--'));
if (pedidos.length === 0) {
  console.error('Uso: yarn publicar <area> | <area/slug> ... [--conferir]');
  process.exit(1);
}

const pastaRascunho = path.join(RAIZ, 'guias', 'rascunho', idioma);
const slugs = pedidos.flatMap((p) =>
  p.includes('/')
    ? [p]
    : existsSync(path.join(pastaRascunho, p))
      ? readdirSync(path.join(pastaRascunho, p))
          .filter((f) => f.endsWith('.yml') && !f.startsWith('_'))
          .map((f) => `${p}/${f.replace(/\.yml$/, '')}`)
      : [],
);

type Figura = Extract<Bloco, { tipo: 'figura' }> & { captura?: { alvos?: unknown[] }; claro?: boolean };

function figuras(blocos: Bloco[], saida: Figura[] = []): Figura[] {
  for (const b of blocos) {
    if (b.tipo === 'figura') saida.push(b as Figura);
    if (b.tipo === 'passos') b.itens.forEach((p) => figuras(p.blocos, saida));
  }
  return saida;
}

function pendencias(guia: Guia): string[] {
  const faltas: string[] = [];
  for (const f of guia.secoes.flatMap((s) => figuras(s.blocos))) {
    const base = path.join(RAIZ, 'img', `${f.imagem}.${idioma}`);
    if (!existsSync(`${base}.${f.formato || 'jpg'}`)) faltas.push(`sem print: ${f.imagem}`);
    else if (!soEscuro && !existsSync(`${base}.claro.${f.formato || 'jpg'}`)) faltas.push(`sem print claro: ${f.imagem}`);
    else if ((f.legenda?.length ?? 0) > 0 && (f.marcas?.length ?? 0) < f.legenda.length) faltas.push(`marcas faltando: ${f.imagem} (${f.marcas?.length ?? 0} de ${f.legenda.length})`);
  }
  return [...new Set(faltas)];
}

const fila = parse(readFileSync(path.join(RAIZ, 'fila.yml'), 'utf8')) as { ondas: Array<{ guias: Array<{ slug?: string; estado: string }> }> };
const ordemFila = fila.ondas.flatMap((o) => o.guias.map((g) => g.slug).filter(Boolean)) as string[];
const posicao = (s: string) => (ordemFila.indexOf(s) < 0 ? 9999 : ordemFila.indexOf(s));

const centralArquivo = path.join(RAIZ, 'guias', idioma, 'central.yml');
const central = parse(readFileSync(centralArquivo, 'utf8')) as { areas: Array<{ slug: string; guias: string[] } & Record<string, unknown>> };
const mapaTexto = readFileSync(path.join(RAIZ, 'guias.yml'), 'utf8');
const mapa = (parse(mapaTexto) ?? {}) as Record<string, unknown>;

let publicados = 0;
let barrados = 0;
for (const slug of slugs.sort((a, b) => posicao(a) - posicao(b))) {
  const origem = path.join(pastaRascunho, `${slug}.yml`);
  if (!existsSync(origem)) {
    console.log(`--  ${slug}: rascunho não encontrado`);
    barrados++;
    continue;
  }
  const guia = parse(readFileSync(origem, 'utf8')) as Guia;
  const faltas = pendencias(guia);
  if (faltas.length) {
    console.log(`--  ${slug}: ${faltas.join('; ')}`);
    barrados++;
    continue;
  }
  if (conferir) {
    console.log(`ok  ${slug}: pronto para publicar`);
    continue;
  }

  for (const f of guia.secoes.flatMap((s) => figuras(s.blocos))) delete f.captura;
  const [area] = slug.split('/');
  const destino = path.join(RAIZ, 'guias', idioma, `${slug}.yml`);
  mkdirSync(path.dirname(destino), { recursive: true });
  writeFileSync(destino, stringify(guia, { lineWidth: 0 }));

  let bloco = central.areas.find((a) => a.slug === area);
  if (!bloco) {
    const dados = AREAS[area] ?? { rotulo: area, titulo: area, descricao: '', onde: '' };
    bloco = { slug: area, ...dados, guias: [] };
    central.areas.push(bloco);
  }
  if (!bloco.guias.includes(slug)) {
    bloco.guias.push(slug);
    const novos = bloco.guias.filter((g) => ordemFila.includes(g)).sort((a, b) => posicao(a) - posicao(b));
    bloco.guias = [...bloco.guias.filter((g) => !ordemFila.includes(g)), ...novos];
  }

  if (!(slug in mapa)) {
    const areaArquivo = path.join(pastaRascunho, area, '_area.yml');
    const item = existsSync(areaArquivo)
      ? ((parse(readFileSync(areaArquivo, 'utf8')) as { guias?: Array<Record<string, unknown>> }).guias ?? []).find((g) => g.slug === slug)
      : null;
    const telas = ((item?.telas as Array<string | { chave: string; existe_em_telas_yml?: boolean }>) ?? [])
      .filter((t) => typeof t === 'string' || t.existe_em_telas_yml !== false)
      .map((t) => (typeof t === 'string' ? t : t.chave));
    const entrada = { [slug]: { telas, pedido_ia: (item?.pedido_ia as string | null) ?? null, antigos: (item?.antigos as string[]) ?? [] } };
    appendFileSync(path.join(RAIZ, 'guias.yml'), stringify(entrada, { lineWidth: 0 }));
    mapa[slug] = true;
  }

  for (const onda of fila.ondas) for (const g of onda.guias) if (g.slug === slug) g.estado = 'publicado';
  rmSync(origem);
  publicados++;
  console.log(`ok  ${slug}: publicado`);
}

if (!conferir && publicados > 0) {
  writeFileSync(centralArquivo, stringify(central, { lineWidth: 0 }));
  const filaArquivo = path.join(RAIZ, 'fila.yml');
  const cabecalho = readFileSync(filaArquivo, 'utf8').split('\nondas:')[0];
  writeFileSync(filaArquivo, `${cabecalho}\n${stringify(fila, { lineWidth: 0 })}`);
}
console.log(`\n${publicados} publicado(s), ${barrados} com pendência.`);
if (barrados > 0) process.exitCode = 1;
