import type { Locator, Page } from 'playwright';

/**
 * Formato de um roteiro de vídeo (telas/<slug>/roteiro.ts).
 *
 * Cada passo tem a fala da narração e, opcionalmente, uma ação na tela.
 * O `gravar` roda as ações em ordem, grava a tela e anota o tempo de cada passo.
 * A duração de um passo é a maior entre: o áudio da fala, a ação e `min_s`.
 */

export interface Ferramentas {
  page: Page;
  /** Endereço do painel (AJUDA_BASE_URL). */
  base: string;
  /** Id da área de membros usada na gravação (cookie `tenant` ou AJUDA_TENANT_ID). */
  tenant: string;
  /** Move o cursor até o elemento, clica e registra o clique (vira zoom no vídeo). */
  clicar(alvo: Locator, opcoes?: { zoom?: boolean }): Promise<void>;
  /** Clica no campo e digita letra por letra, em ritmo de pessoa. */
  digitar(alvo: Locator, texto: string): Promise<void>;
  /** Marca o elemento com uma moldura no vídeo, sem clicar. */
  destacar(alvo: Locator, segundos?: number): Promise<void>;
  /** Move o cursor até o elemento sem clicar. */
  apontar(alvo: Locator): Promise<void>;
  esperar(ms: number): Promise<void>;
  /** Valores guardados entre passos (por exemplo o id de algo criado). */
  memoria: Record<string, string>;
}

export interface Passo {
  id: string;
  /** Texto falado na versão longa. Frase curta, "você", sem travessão. */
  fala: string;
  /** Se presente, o passo entra no vídeo curto com esta fala (ou `true` para usar `fala`). */
  curto?: string | true;
  acao?: (f: Ferramentas) => Promise<void>;
  /** Duração mínima do passo, em segundos. */
  min_s?: number;
}

export interface Roteiro {
  chave: string;
  slug: string;
  /** Título mostrado na abertura. */
  titulo: string;
  /** Título da versão longa (vai para `video_longo.titulo`). */
  titulo_longo?: string;
  /** Roda antes de a gravação começar (login já feito). Use para preparar dados. */
  preparar?: (f: Ferramentas) => Promise<void>;
  /** Caminho aberto no início da gravação. Recebe o tenant. */
  inicio: (f: { tenant: string; memoria: Record<string, string> }) => string;
  passos: Passo[];
  /** Roda depois da gravação. Use para apagar o que o roteiro criou. */
  limpar?: (f: Ferramentas) => Promise<void>;
}

export function definirRoteiro(roteiro: Roteiro): Roteiro {
  const ids = new Set<string>();
  for (const passo of roteiro.passos) {
    if (ids.has(passo.id)) throw new Error(`Passo repetido no roteiro ${roteiro.slug}: ${passo.id}`);
    ids.add(passo.id);
    for (const texto of [passo.fala, typeof passo.curto === 'string' ? passo.curto : '']) {
      if (/[—–]/.test(texto)) throw new Error(`Fala com travessão em ${roteiro.slug}/${passo.id}`);
    }
  }
  return roteiro;
}

/** Fala usada em cada variante; `null` quando o passo não entra no curto. */
export function falaDe(passo: Passo, variante: 'curto' | 'longo'): string | null {
  if (variante === 'longo') return passo.fala;
  if (!passo.curto) return null;
  return passo.curto === true ? passo.fala : passo.curto;
}

/** Estimativa de duração da fala em português (cerca de 15 letras por segundo) quando ainda não há áudio. */
export function estimarFala(texto: string): number {
  return Math.max(1.6, Math.round((texto.length / 15 + 0.4) * 10) / 10);
}

/* Arquivos gerados em saida/<slug>/ */

export interface FalaGerada {
  id: string;
  texto: string;
  /** Arquivo de áudio relativo a saida/<slug>/, ou null sem voz. */
  audio: string | null;
  duracao_s: number;
  estimada: boolean;
}

export interface Narracao {
  slug: string;
  provedor: string | null;
  voz: string | null;
  gerado_em: string;
  curto: FalaGerada[];
  longo: FalaGerada[];
}

export interface Clique {
  t: number;
  x: number;
  y: number;
  zoom: boolean;
}

export interface Destaque {
  t: number;
  dur: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface TempoPasso {
  id: string;
  /** Segundos desde o início do arquivo de vídeo. */
  inicio: number;
  fim: number;
  /** Momento em que a ação do passo terminou. */
  fim_acao: number;
}

export interface Tempos {
  slug: string;
  gravado_em: string;
  largura: number;
  altura: number;
  video: string;
  duracao_s: number;
  passos: TempoPasso[];
  cliques: Clique[];
  destaques: Destaque[];
}
