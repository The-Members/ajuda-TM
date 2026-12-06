/**
 * Monta o vídeo final de uma tela com o Remotion (motion/).
 *
 *   yarn montar criar-curso            curto e longo
 *   yarn montar criar-curso --curto    só o curto (30 a 60 s)
 *   yarn montar criar-curso --longo    só o longo
 *
 * Junta a gravação (gravar), a narração (narrar) e a identidade da marca:
 * abertura, zoom nos cliques, destaques, legendas e encerramento.
 * Saída em saida/<slug>/: curto.mp4, longo.mp4, a capa (poster) e a legenda .srt de cada um.
 * Com --registrar e AJUDA_VIDEOS_URL_BASE no .env, grava url, poster e duração no texto.md.
 */
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { RAIZ, argumentos, carregarEnv, exigirSlug, pastaSaida, pastaTela } from './lib/comum.ts';
import { estimarFala, falaDe, type Narracao, type Roteiro, type Tempos } from './lib/roteiro.ts';

carregarEnv();
const slug = exigirSlug();
const { opcoes } = argumentos();
const roteiro: Roteiro = (await import(pathToFileURL(path.join(pastaTela(slug), 'roteiro.ts')).href)).default;
const saida = pastaSaida(slug);

for (const arquivo of ['tempos.json', 'gravacao.webm']) {
  if (!existsSync(path.join(saida, arquivo))) {
    console.error(`Falta saida/${slug}/${arquivo}. Rode antes: yarn gravar ${slug}`);
    process.exit(1);
  }
}
const tempos: Tempos = JSON.parse(readFileSync(path.join(saida, 'tempos.json'), 'utf8'));
const narracao: Narracao | null = existsSync(path.join(saida, 'narracao.json'))
  ? JSON.parse(readFileSync(path.join(saida, 'narracao.json'), 'utf8'))
  : null;

const ABERTURA_S = 2.6;
const ENCERRAMENTO_S = 3.2;
const FPS = 30;
const VELOCIDADE_MAX = 2.5;

const publico = path.join(RAIZ, 'motion', 'public', 'gravacoes', slug);
mkdirSync(path.join(publico, 'audio'), { recursive: true });

const cli = path.join(RAIZ, 'node_modules', '@remotion', 'cli', 'remotion-cli.js');
function remotion(args: string[]): void {
  const r = spawnSync(process.execPath, [cli, ...args], { cwd: path.join(RAIZ, 'motion'), stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`ERRO: o Remotion falhou (${args[0]}).`);
    process.exit(1);
  }
}

/**
 * Extrai um trecho da gravação como sequência de imagens (30 por segundo) em motion/public.
 * O Remotion mostra uma imagem por quadro. Ler o vídeo direto (OffthreadVideo) falha nesta máquina com
 * "No frame found at position" quando falta RAM livre, e a gravação do Playwright ainda tem quadros em
 * intervalo irregular. Com imagens o resultado é sempre o mesmo.
 */
function extrairQuadros(nome: string, inicio: number, duracaoGravada: number): { pasta: string; total: number } {
  const pasta = path.join(publico, nome);
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  remotion([
    'ffmpeg', '-y', '-loglevel', 'error',
    '-i', path.join(saida, 'gravacao.webm'),
    '-ss', inicio.toFixed(3), '-t', duracaoGravada.toFixed(3),
    '-r', String(FPS), '-q:v', '2',
    path.join(pasta, '%05d.jpg'),
  ]);
  return { pasta: `gravacoes/${slug}/${nome}`, total: readdirSync(pasta).length };
}

function montarProps(variante: 'curto' | 'longo') {
  const segmentos = [];
  for (const passo of roteiro.passos) {
    const legenda = falaDe(passo, variante);
    const tempo = tempos.passos.find(p => p.id === passo.id);
    if (!legenda || !tempo) continue;
    const fala = narracao?.[variante].find(f => f.id === passo.id && f.texto === legenda);
    const duracaoFala = fala?.duracao_s ?? estimarFala(legenda);
    let audio: string | null = null;
    if (fala?.audio && existsSync(path.join(saida, fala.audio))) {
      copyFileSync(path.join(saida, fala.audio), path.join(publico, fala.audio));
      audio = `gravacoes/${slug}/${fala.audio}`;
    }
    // O segmento dura a fala (com folga). Se a tela demorou mais que isso (carregamento), acelera a tela.
    const alvo = Math.max(duracaoFala + 0.5, passo.min_s ?? 0);
    const gravado = variante === 'longo' ? tempo.fim - tempo.inicio : Math.max(tempo.fim_acao - tempo.inicio + 0.6, alvo);
    const velocidade = Math.min(VELOCIDADE_MAX, Math.max(1, gravado / alvo));
    const duracao = gravado / velocidade;
    const dentro = (t: number) => t >= tempo.inicio - 0.05 && t < tempo.inicio + gravado;
    segmentos.push({
      id: passo.id,
      quadros: extrairQuadros(`${variante}-${passo.id}`, Math.max(0, tempo.inicio), gravado + 0.3),
      duracao: Math.round(duracao * FPS) / FPS,
      velocidade: Math.round(velocidade * 1000) / 1000,
      legenda,
      audio,
      duracaoFala,
      cliques: tempos.cliques.filter(c => dentro(c.t)).map(c => ({ ...c, t: (c.t - tempo.inicio) / velocidade })),
      destaques: tempos.destaques.filter(d => dentro(d.t)).map(d => ({ ...d, t: (d.t - tempo.inicio) / velocidade, dur: d.dur / velocidade })),
    });
  }
  return {
    titulo: variante === 'longo' ? roteiro.titulo_longo ?? roteiro.titulo : roteiro.titulo,
    variante,
    larguraVideo: tempos.largura,
    alturaVideo: tempos.altura,
    segmentos,
    encerramento: 'Ficou com dúvida? Abra a Ajuda no topo da tela.',
  };
}

function srt(props: ReturnType<typeof montarProps>): string {
  const p = (n: number, t = 2) => String(n).padStart(t, '0');
  const tempo = (s: number) => {
    const ms = Math.round(s * 1000);
    return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
  };
  let t = ABERTURA_S;
  return props.segmentos
    .map((s, i) => {
      const bloco = `${i + 1}\n${tempo(t)} --> ${tempo(t + Math.min(s.duracao, s.duracaoFala + 0.3))}\n${s.legenda}\n`;
      t += s.duracao;
      return bloco;
    })
    .join('\n');
}

function registrarNoTexto(variante: 'curto' | 'longo', duracao: number, titulo: string): void {
  const base = (process.env.AJUDA_VIDEOS_URL_BASE || '').replace(/\/$/, '');
  if (!base) {
    console.log('AVISO: --registrar pede AJUDA_VIDEOS_URL_BASE no .env. O texto.md não foi alterado.');
    return;
  }
  const arquivo = path.join(pastaTela(slug), 'texto.md');
  const url = `${base}/${slug}/${variante}.mp4`;
  const poster = `${base}/${slug}/${variante}.jpg`;
  const linha =
    variante === 'curto'
      ? `video_curto: { url: ${url}, poster: ${poster}, duracao_s: ${duracao} }`
      : `video_longo: { url: ${url}, poster: ${poster}, duracao_s: ${duracao}, titulo: ${JSON.stringify(titulo)} }`;
  const texto = readFileSync(arquivo, 'utf8').replace(new RegExp(`^video_${variante}:.*$`, 'm'), linha);
  writeFileSync(arquivo, texto);
  console.log(`texto.md atualizado: video_${variante} aponta para ${url}`);
}

const variantes = (['curto', 'longo'] as const).filter(v => opcoes.has(`--${v}`) || (!opcoes.has('--curto') && !opcoes.has('--longo')));
for (const variante of variantes) {
  const props = montarProps(variante);
  if (!props.segmentos.length) {
    console.log(`AVISO: nenhum passo marcado para o ${variante}. Pulei.`);
    continue;
  }
  const total = ABERTURA_S + props.segmentos.reduce((s, x) => s + x.duracao, 0) + ENCERRAMENTO_S;
  const arquivoProps = path.join(saida, `props-${variante}.json`);
  writeFileSync(arquivoProps, JSON.stringify(props, null, 2));
  writeFileSync(path.join(saida, `${variante}.srt`), srt(props));

  console.log(`\n${slug} ${variante}: ${props.segmentos.length} trechos, ${total.toFixed(1)} s${props.segmentos.some(s => s.audio) ? '' : ' (sem voz, só legenda)'}`);
  if (variante === 'curto' && (total < 30 || total > 60)) {
    console.log(`AVISO: o curto deve ter de 30 a 60 s e ficou com ${total.toFixed(1)} s. Ajuste as falas marcadas com \`curto\` no roteiro.`);
  }
  const concorrencia = process.env.AJUDA_RENDER_CONCORRENCIA || '2';
  const mp4 = path.join(saida, `${variante}.mp4`);
  remotion(['render', 'src/index.ts', 'Tutorial', mp4, `--props=${arquivoProps}`, `--concurrency=${concorrencia}`, '--codec=h264', '--crf=20', '--log=error']);
  // Capa: um quadro do primeiro trecho, já com a tela aparecendo.
  const quadroDaCapa = Math.round((ABERTURA_S + Math.min(1.5, props.segmentos[0].duracao / 2)) * FPS);
  remotion(['still', 'src/index.ts', 'Tutorial', path.join(saida, `${variante}.jpg`), `--props=${arquivoProps}`, `--frame=${quadroDaCapa}`, '--image-format=jpeg', '--log=error']);
  console.log(`Pronto: saida/${slug}/${variante}.mp4 (${(statSync(mp4).size / 1048576).toFixed(1)} MB), capa ${variante}.jpg, legenda ${variante}.srt`);
  if (opcoes.has('--registrar')) registrarNoTexto(variante, Math.round(total), props.titulo);
}
