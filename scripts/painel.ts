/**
 * Gera `saida/painel/telas.json`: as linhas que o painel de status (artefato "Central de Ajuda: status das telas") lê.
 * Rode depois do `yarn verificar`. Uma linha por tela, com 1 ou 0 em cada coluna de conteúdo.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const status = JSON.parse(readFileSync(join(raiz, 'status.json'), 'utf8'));
const bit = (valor: unknown): number => (valor === true ? 1 : 0);

const linhas = status.telas.map((tela: Record<string, unknown>) => ({
  chave: tela.chave,
  slug: tela.slug,
  tela: tela.titulo_tela,
  area: tela.area,
  prioridade: tela.prioridade,
  texto: bit(tela.tem_texto),
  roteiro: bit(tela.tem_roteiro),
  video_curto: bit(tela.tem_video_curto),
  video_longo: bit(tela.tem_video_longo),
  curto_local: bit(tela.render_local_curto),
  longo_local: bit(tela.render_local_longo),
  desatualizado: bit(tela.desatualizado),
  registrado_em: tela.registrado_em ?? '',
  verificado_em: tela.ultima_verificacao,
  fontes_faltando: Array.isArray(tela.fontes_sem_arquivo) ? tela.fontes_sem_arquivo.length : 0,
}));

const destino = join(raiz, 'saida', 'painel', 'telas.json');
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(linhas));

console.log(`${linhas.length} telas em ${destino} (status gerado em ${status.gerado_em})`);
