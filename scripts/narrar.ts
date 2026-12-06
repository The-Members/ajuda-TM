/**
 * Gera a narração de um roteiro.
 *
 *   yarn narrar criar-curso
 *
 * Com a chave de voz no .env: um áudio por fala em saida/<slug>/audio/ e as durações reais.
 * Sem a chave: só as legendas, com duração estimada, e um aviso. O vídeo sai mudo, com legenda.
 * Fala que não mudou desde a última vez não é gerada de novo (não gasta crédito).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { carregarEnv, exigirSlug, pastaSaida, pastaTela } from './lib/comum.ts';
import { estimarFala, falaDe, type FalaGerada, type Narracao, type Roteiro } from './lib/roteiro.ts';
import { chaveQueFalta, provedorDeVoz } from './lib/voz.ts';

carregarEnv();
const slug = exigirSlug();
const roteiro: Roteiro = (await import(pathToFileURL(path.join(pastaTela(slug), 'roteiro.ts')).href)).default;
const saida = pastaSaida(slug);
mkdirSync(path.join(saida, 'audio'), { recursive: true });

const provedor = provedorDeVoz();
const arquivoNarracao = path.join(saida, 'narracao.json');
const anterior: Narracao | null = existsSync(arquivoNarracao) ? JSON.parse(readFileSync(arquivoNarracao, 'utf8')) : null;
const cache = new Map<string, FalaGerada>();
for (const fala of [...(anterior?.curto ?? []), ...(anterior?.longo ?? [])]) {
  if (fala.audio && !fala.estimada && existsSync(path.join(saida, fala.audio))) cache.set(fala.texto, fala);
}

let geradas = 0;
async function gerar(id: string, texto: string): Promise<FalaGerada> {
  if (!provedor) return { id, texto, audio: null, duracao_s: estimarFala(texto), estimada: true };
  const pronta = cache.get(texto);
  if (pronta && anterior?.provedor === provedor.nome && anterior?.voz === provedor.voz) return { ...pronta, id };
  const audio = await provedor.sintetizar(texto);
  const nome = `audio/${createHash('sha1').update(`${provedor.nome}:${provedor.voz}:${texto}`).digest('hex').slice(0, 12)}.${audio.extensao}`;
  writeFileSync(path.join(saida, nome), audio.bytes);
  geradas++;
  const fala = { id, texto, audio: nome, duracao_s: Math.round(audio.duracao_s * 100) / 100, estimada: false };
  cache.set(texto, fala);
  return fala;
}

const narracao: Narracao = {
  slug,
  provedor: provedor?.nome ?? null,
  voz: provedor?.voz ?? null,
  gerado_em: new Date().toISOString(),
  curto: [],
  longo: [],
};
for (const variante of ['longo', 'curto'] as const) {
  for (const passo of roteiro.passos) {
    const texto = falaDe(passo, variante);
    if (texto) narracao[variante].push(await gerar(passo.id, texto));
  }
}
writeFileSync(arquivoNarracao, JSON.stringify(narracao, null, 2) + '\n');

function tempo(segundos: number): string {
  const ms = Math.round(segundos * 1000);
  const p = (n: number, t = 2) => String(n).padStart(t, '0');
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
}
/** Legenda do roteiro (tempos da fala em sequência). A legenda sincronizada com o vídeo final sai do `montar`. */
for (const variante of ['curto', 'longo'] as const) {
  let t = 0;
  const blocos = narracao[variante].map((fala, i) => {
    const bloco = `${i + 1}\n${tempo(t)} --> ${tempo(t + fala.duracao_s)}\n${fala.texto}\n`;
    t += fala.duracao_s + 0.4;
    return bloco;
  });
  writeFileSync(path.join(saida, `legendas-${variante}.srt`), blocos.join('\n'));
}

const total = (v: 'curto' | 'longo') => narracao[v].reduce((s, f) => s + f.duracao_s, 0).toFixed(1);
console.log(`${slug}: ${narracao.longo.length} falas no longo (${total('longo')} s), ${narracao.curto.length} no curto (${total('curto')} s).`);
if (provedor) {
  console.log(`Voz: ${provedor.nome} (${provedor.voz}). ${geradas} áudio(s) novo(s), o resto veio do cache.`);
} else {
  console.log(`AVISO: sem ${chaveQueFalta()} no .env. Gerei só as legendas, com duração estimada. O vídeo sai sem voz.`);
}
