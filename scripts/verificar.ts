/**
 * Confere se o conteúdo de cada tela ainda bate com o código dela.
 *
 *   yarn verificar                  compara e escreve status.json
 *   yarn verificar --registrar      registra o hash atual de todas as telas que já têm texto
 *   yarn verificar --registrar criar-curso   registra só uma tela (depois de revisar o conteúdo)
 *
 * O hash de uma tela é o SHA-256 dos arquivos que casam com os globs de `fontes`.
 * O último hash registrado fica em `fontes.lock.json` e é copiado para `fontes_hash` no telas.yml
 * (o agent-tm guarda esse valor ao sincronizar). Tela com texto e hash diferente fica `desatualizado`.
 */
import { createHash } from 'node:crypto';
import { existsSync, globSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseDocument, isMap, isSeq, type YAMLMap } from 'yaml';
import { RAIZ, argumentos, carregarEnv, lerTelas, lerTexto, pastaSaida, pastaTela, workspace } from './lib/comum.ts';

carregarEnv();

interface Registro {
  hash: string;
  registrado_em: string;
  arquivos: number;
}

const ARQUIVO_LOCK = path.join(RAIZ, 'fontes.lock.json');
const ARQUIVO_STATUS = path.join(RAIZ, 'status.json');
const CHAVE = /^(admin|ai|mentoria|player):\/[a-z0-9\-_/:.]*(#[a-z0-9\-_.]+)?$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function hashDasFontes(globs: string[], raiz: string): { hash: string; arquivos: number; vazios: string[] } {
  const arquivos = new Set<string>();
  const vazios: string[] = [];
  for (const glob of globs) {
    // Colchetes de rota dinâmica do Next ([id].tsx) são literais, não classe de caracteres.
    // No Windows a barra invertida é separador, então o escape é a classe `[[]`.
    const padrao = glob.replace(/\[/g, '[[]');
    const achados = globSync(padrao, { cwd: raiz }).filter(a => statSync(path.join(raiz, a)).isFile());
    if (!achados.length) vazios.push(glob);
    for (const a of achados) arquivos.add(a.split(path.sep).join('/'));
  }
  const total = createHash('sha256');
  for (const arquivo of [...arquivos].sort()) {
    // Fim de linha normalizado: o mesmo código dá o mesmo hash no Windows, no WSL e no Mac.
    const conteudo = readFileSync(path.join(raiz, arquivo));
    const normalizado = conteudo.includes(0) ? conteudo : Buffer.from(conteudo.toString('utf8').replace(/\r\n/g, '\n'));
    total.update(arquivo).update('\0').update(createHash('sha256').update(normalizado).digest('hex')).update('\n');
  }
  return { hash: arquivos.size ? total.digest('hex') : '', arquivos: arquivos.size, vazios };
}

const { slugs, opcoes } = argumentos();
const registrar = opcoes.has('--registrar');
const raiz = workspace();
const telas = lerTelas();
const lock: Record<string, Registro> = existsSync(ARQUIVO_LOCK) ? JSON.parse(readFileSync(ARQUIVO_LOCK, 'utf8')) : {};
const agora = new Date().toISOString();

const problemas: string[] = [];
const chaves = new Set<string>();
const vistos = new Set<string>();
for (const tela of telas) {
  if (!CHAVE.test(tela.chave)) problemas.push(`chave fora do formato: ${tela.chave}`);
  if (!SLUG.test(tela.slug)) problemas.push(`slug fora do formato: ${tela.slug}`);
  if (chaves.has(tela.chave)) problemas.push(`chave repetida: ${tela.chave}`);
  if (vistos.has(tela.slug)) problemas.push(`slug repetido: ${tela.slug}`);
  if (!tela.titulo_tela || !tela.area || !tela.prioridade) problemas.push(`campos faltando em ${tela.slug}`);
  if (!Array.isArray(tela.fontes) || !tela.fontes.length) problemas.push(`sem fontes: ${tela.slug}`);
  chaves.add(tela.chave);
  vistos.add(tela.slug);
}
for (const slug of slugs) if (!vistos.has(slug)) problemas.push(`slug desconhecido: ${slug}`);
if (problemas.length) {
  console.error('telas.yml com problemas:\n- ' + problemas.join('\n- '));
  process.exit(1);
}

const linhas: Record<string, any>[] = [];
const semArquivo: string[] = [];
for (const tela of telas) {
  const texto = lerTexto(tela.slug);
  const { hash, arquivos, vazios } = hashDasFontes(tela.fontes, raiz);
  for (const glob of vazios) semArquivo.push(`${tela.slug}: ${glob}`);

  if (registrar && texto && hash && (!slugs.length || slugs.includes(tela.slug))) {
    lock[tela.slug] = { hash, registrado_em: agora, arquivos };
  }
  const registrado = lock[tela.slug] ?? null;
  const saida = pastaSaida(tela.slug);

  linhas.push({
    chave: tela.chave,
    slug: tela.slug,
    titulo_tela: tela.titulo_tela,
    area: tela.area,
    prioridade: tela.prioridade,
    tem_texto: !!texto,
    tem_roteiro: existsSync(path.join(pastaTela(tela.slug), 'roteiro.ts')),
    tem_video_curto: !!texto?.frontmatter.video_curto?.url,
    tem_video_longo: !!texto?.frontmatter.video_longo?.url,
    // Vídeo renderizado nesta máquina e ainda não publicado (a url no texto.md continua nula).
    render_local_curto: existsSync(path.join(saida, 'curto.mp4')),
    render_local_longo: existsSync(path.join(saida, 'longo.mp4')),
    ultima_verificacao: agora,
    // Só faz sentido para tela com conteúdo: o código mudou depois do último registro.
    desatualizado: !!texto && (!registrado || registrado.hash !== hash),
    hash_atual: hash || null,
    hash_registrado: registrado?.hash ?? null,
    registrado_em: registrado?.registrado_em ?? null,
    arquivos_fonte: arquivos,
    fontes_sem_arquivo: vazios,
  });
}

if (registrar) {
  writeFileSync(ARQUIVO_LOCK, JSON.stringify(lock, null, 2) + '\n');
  // Copia o hash registrado para o telas.yml sem perder comentários.
  const arquivoTelas = path.join(RAIZ, 'telas.yml');
  const doc = parseDocument(readFileSync(arquivoTelas, 'utf8'));
  if (isSeq(doc.contents)) {
    for (const item of doc.contents.items) {
      if (!isMap(item)) continue;
      const registro = lock[String(item.get('slug'))];
      if (registro) (item as YAMLMap).set('fontes_hash', registro.hash);
    }
  }
  writeFileSync(arquivoTelas, doc.toString({ lineWidth: 0 }));
}

const comTexto = linhas.filter(l => l.tem_texto);
const status = {
  gerado_em: agora,
  workspace: path.basename(raiz),
  resumo: {
    telas: linhas.length,
    com_texto: comTexto.length,
    com_roteiro: linhas.filter(l => l.tem_roteiro).length,
    com_video_curto: linhas.filter(l => l.tem_video_curto).length,
    com_video_longo: linhas.filter(l => l.tem_video_longo).length,
    desatualizadas: linhas.filter(l => l.desatualizado).length,
    por_prioridade: Object.fromEntries(
      [1, 2, 3].map(p => [p, { telas: linhas.filter(l => l.prioridade === p).length, com_texto: comTexto.filter(l => l.prioridade === p).length }]),
    ),
  },
  telas: linhas,
};
writeFileSync(ARQUIVO_STATUS, JSON.stringify(status, null, 2) + '\n');

console.log(`${linhas.length} telas, ${comTexto.length} com texto, ${status.resumo.com_video_curto} com vídeo curto, ${status.resumo.com_video_longo} com vídeo longo.`);
for (const l of linhas.filter(x => x.desatualizado)) {
  console.log(`DESATUALIZADA  ${l.slug}  ${l.hash_registrado ? 'o código mudou desde o último registro' : 'nunca registrada (rode com --registrar depois de revisar)'}`);
}
if (semArquivo.length) {
  console.log(`\nGlobs de fontes que não casaram com nenhum arquivo (${semArquivo.length}):`);
  for (const s of semArquivo) console.log(`- ${s}`);
}
console.log(`\nstatus.json escrito${registrar ? ', fontes.lock.json e telas.yml atualizados' : ''}.`);
process.exit(status.resumo.desatualizadas && opcoes.has('--estrito') ? 1 : 0);
