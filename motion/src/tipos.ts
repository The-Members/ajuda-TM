export interface CliqueNoSegmento {
  /** Segundos desde o início do segmento, já na velocidade final. */
  t: number;
  x: number;
  y: number;
  zoom: boolean;
}

export interface DestaqueNoSegmento {
  t: number;
  dur: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Segmento {
  id: string;
  /** Trecho da gravação como imagens numeradas (00001.jpg em diante) em motion/public. */
  quadros: { pasta: string; total: number };
  /** Duração do segmento no vídeo final, em segundos. */
  duracao: number;
  /** Maior que 1 acelera a tela (esperas de carregamento mais longas que a fala). */
  velocidade: number;
  legenda: string;
  /** Áudio da fala em motion/public, ou null sem voz. */
  audio: string | null;
  duracaoFala: number;
  cliques: CliqueNoSegmento[];
  destaques: DestaqueNoSegmento[];
}

/** `type` e não `interface`: o Remotion exige props compatíveis com Record<string, unknown>. */
export type PropsTutorial = {
  titulo: string;
  variante: 'curto' | 'longo';
  larguraVideo: number;
  alturaVideo: number;
  segmentos: Segmento[];
  encerramento: string;
};

export const FPS = 30;
export const LARGURA = 1920;
export const ALTURA = 1080;
export const ABERTURA_S = 2.6;
export const ENCERRAMENTO_S = 3.2;

/** Marca: peças de abertura e encerramento usam preto e #0000FF. A interface usa o azul de ação. */
export const COR = {
  preto: '#000000',
  marca: '#0000FF',
  acao: '#1A47F7',
  chrome: '#0B0B13',
  superficie: '#F0F3F4',
  branco: '#FFFFFF',
  apagado: '#9BA0B4',
};

export function duracaoTotal(props: PropsTutorial): number {
  return ABERTURA_S + props.segmentos.reduce((s, x) => s + x.duracao, 0) + ENCERRAMENTO_S;
}
