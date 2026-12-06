import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

/** Raiz do repositório ajuda-TM. */
export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

/** Pasta onde os repositórios da The Members ficam lado a lado (os globs de `fontes` partem daqui). */
export function workspace(): string {
  return path.resolve(process.env.AJUDA_WORKSPACE || path.join(RAIZ, '..'));
}

export function carregarEnv(): void {
  const arquivo = path.join(RAIZ, '.env');
  if (existsSync(arquivo)) process.loadEnvFile(arquivo);
}

export interface Tela {
  chave: string;
  slug: string;
  titulo_tela: string;
  area: string;
  prioridade: number;
  fontes: string[];
  flag: string | null;
  fontes_hash?: string;
}

export function lerTelas(): Tela[] {
  const telas = parse(readFileSync(path.join(RAIZ, 'telas.yml'), 'utf8')) as Tela[];
  if (!Array.isArray(telas)) throw new Error('telas.yml precisa ser uma lista.');
  return telas;
}

export function pastaTela(slug: string): string {
  return path.join(RAIZ, 'telas', slug);
}

export function pastaSaida(slug: string): string {
  return path.join(RAIZ, 'saida', slug);
}

export interface Frontmatter {
  titulo?: string;
  resumo?: string;
  passos?: string[];
  video_curto?: { url: string | null; poster: string | null; duracao_s: number | null };
  video_longo?: { url: string | null; poster: string | null; duracao_s: number | null; titulo: string | null };
  relacionados?: string[];
  idioma?: string;
}

export function lerTexto(slug: string): { frontmatter: Frontmatter; corpo: string } | null {
  const arquivo = path.join(pastaTela(slug), 'texto.md');
  if (!existsSync(arquivo)) return null;
  const bruto = readFileSync(arquivo, 'utf8').replace(/\r\n/g, '\n');
  const casou = bruto.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
  if (!casou) throw new Error(`${slug}/texto.md sem frontmatter.`);
  return { frontmatter: (parse(casou[1]) ?? {}) as Frontmatter, corpo: casou[2] };
}

/** Slug pedido na linha de comando (primeiro argumento que não começa com `--`). */
export function argumentos(): { slugs: string[]; opcoes: Set<string>; valor: (nome: string) => string | undefined } {
  const args = process.argv.slice(2);
  const slugs = args.filter(a => !a.startsWith('--'));
  const opcoes = new Set(args.filter(a => a.startsWith('--')).map(a => a.replace(/=.*$/, '')));
  const valor = (nome: string) => args.find(a => a.startsWith(`${nome}=`))?.slice(nome.length + 1);
  return { slugs, opcoes, valor };
}

export function exigirSlug(): string {
  const { slugs } = argumentos();
  if (slugs.length !== 1) {
    console.error('Informe o slug da tela. Exemplo: yarn gravar criar-curso');
    process.exit(2);
  }
  if (!existsSync(path.join(pastaTela(slugs[0]), 'roteiro.ts'))) {
    console.error(`Não achei telas/${slugs[0]}/roteiro.ts`);
    process.exit(2);
  }
  return slugs[0];
}
