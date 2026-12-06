/**
 * Produz o vídeo de uma tela de ponta a ponta: narrar, gravar, montar.
 *
 *   yarn produzir criar-curso            curto e longo
 *   yarn produzir criar-curso --curto    só o curto
 *
 * Um vídeo por vez: gravar e renderizar pesam na máquina.
 */
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { RAIZ, argumentos, exigirSlug } from './lib/comum.ts';

const slug = exigirSlug();
const { opcoes } = argumentos();
const extras = [...opcoes].filter(o => ['--curto', '--longo', '--registrar'].includes(o));

for (const [etapa, args] of [
  ['narrar', [slug]],
  ['gravar', [slug]],
  ['montar', [slug, ...extras]],
] as const) {
  console.log(`\n== ${etapa} ${slug} ==`);
  const r = spawnSync(process.execPath, [path.join(RAIZ, 'scripts', `${etapa}.ts`), ...args], { cwd: RAIZ, stdio: 'inherit' });
  if (r.status !== 0) {
    console.error(`Parei em "${etapa}".`);
    process.exit(r.status ?? 1);
  }
}
