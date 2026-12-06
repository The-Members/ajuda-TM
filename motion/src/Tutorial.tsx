import React from 'react';
import { loadFont } from '@remotion/google-fonts/RethinkSans';
import {
  AbsoluteFill,
  Audio,
  Easing,
  Img,
  Sequence,
  Series,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { ABERTURA_S, ALTURA, COR, ENCERRAMENTO_S, LARGURA, type PropsTutorial, type Segmento } from './tipos';

const { fontFamily } = loadFont('normal', { weights: ['400', '500', '600', '700'], subsets: ['latin', 'latin-ext'] });

const suave = Easing.bezier(0.22, 1, 0.36, 1);
const fixo = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/* Abertura: bloco azul entra da direita, título sobe. Cantos retos, sem sombra. */
const Abertura: React.FC<{ titulo: string; variante: PropsTutorial['variante'] }> = ({ titulo, variante }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const bloco = interpolate(frame, [0, 0.7 * fps], [LARGURA, LARGURA - 560], { ...fixo, easing: suave });
  const entra = (atraso: number) => ({
    opacity: interpolate(frame, [atraso * fps, (atraso + 0.45) * fps], [0, 1], fixo),
    transform: `translateY(${interpolate(frame, [atraso * fps, (atraso + 0.6) * fps], [28, 0], { ...fixo, easing: suave })}px)`,
  });
  const sai = interpolate(frame, [durationInFrames - 8, durationInFrames], [1, 0], fixo);
  return (
    <AbsoluteFill style={{ backgroundColor: COR.preto, fontFamily, opacity: sai }}>
      <div style={{ position: 'absolute', left: bloco, top: 0, width: 560, height: ALTURA, backgroundColor: COR.marca }} />
      <div style={{ position: 'absolute', left: 140, top: 120, ...entra(0.15) }}>
        <Img src={staticFile('tm-logo-white.svg')} style={{ height: 34 }} />
      </div>
      <div style={{ position: 'absolute', left: 140, bottom: 150, width: 1080 }}>
        <div style={{ color: COR.apagado, fontSize: 26, fontWeight: 600, letterSpacing: 5, textTransform: 'uppercase', ...entra(0.3) }}>
          {variante === 'curto' ? 'Tutorial rápido' : 'Aula completa'}
        </div>
        <div style={{ color: COR.branco, fontSize: 92, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2, marginTop: 22, ...entra(0.42) }}>
          {titulo}
        </div>
      </div>
    </AbsoluteFill>
  );
};

const Encerramento: React.FC<{ texto: string }> = ({ texto }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const barra = interpolate(frame, [0.1 * fps, 0.8 * fps], [0, 220], { ...fixo, easing: suave });
  const opacidade = interpolate(frame, [0.15 * fps, 0.6 * fps], [0, 1], fixo);
  return (
    <AbsoluteFill style={{ backgroundColor: COR.preto, fontFamily, justifyContent: 'center', paddingLeft: 140 }}>
      <div style={{ width: barra, height: 10, backgroundColor: COR.marca }} />
      <div style={{ color: COR.branco, fontSize: 64, fontWeight: 700, lineHeight: 1.1, letterSpacing: -1, marginTop: 40, width: 1300, opacity: opacidade }}>
        {(texto.match(/[^.!?]+[.!?]*/g) ?? [texto]).map((frase, i) => (
          <div key={i}>{frase.trim()}</div>
        ))}
      </div>
      <div style={{ marginTop: 64, opacity: opacidade }}>
        <Img src={staticFile('tm-logo-white.svg')} style={{ height: 30 }} />
      </div>
    </AbsoluteFill>
  );
};

/** Quebra a fala em trechos curtos de legenda e reparte o tempo pelo tamanho de cada um. */
function trechos(texto: string, duracao: number): { texto: string; de: number; ate: number }[] {
  const frases = texto.match(/[^.!?]+[.!?]*/g)?.map(f => f.trim()).filter(Boolean) ?? [texto];
  const partes: string[] = [];
  for (const frase of frases) {
    if (frase.length <= 92) {
      partes.push(frase);
      continue;
    }
    let atual = '';
    for (const palavra of frase.split(' ')) {
      if ((atual + ' ' + palavra).trim().length > 80 && atual) {
        partes.push(atual);
        atual = palavra;
      } else {
        atual = (atual + ' ' + palavra).trim();
      }
    }
    if (atual) partes.push(atual);
  }
  const total = partes.reduce((s, p) => s + p.length, 0);
  let t = 0;
  return partes.map(p => {
    const d = (p.length / total) * duracao;
    const trecho = { texto: p, de: t, ate: t + d };
    t += d;
    return trecho;
  });
}

const ZOOM = 1.28;

const Trecho: React.FC<{ segmento: Segmento; props: PropsTutorial }> = ({ segmento, props }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;

  // Zoom no clique: aproxima meio segundo antes, segura, e volta.
  let escala = 1;
  let origem = { x: props.larguraVideo / 2, y: props.alturaVideo / 2 };
  for (const clique of segmento.cliques) {
    if (!clique.zoom) continue;
    const e = interpolate(t, [clique.t - 0.55, clique.t - 0.05, clique.t + 1.1, clique.t + 1.7], [1, ZOOM, ZOOM, 1], { ...fixo, easing: Easing.inOut(Easing.cubic) });
    if (e > escala) {
      escala = e;
      origem = clique;
    }
  }

  // Uma imagem por quadro; `velocidade` pula imagens para encurtar esperas de carregamento.
  const quadro = Math.min(segmento.quadros.total, Math.floor(frame * segmento.velocidade) + 1);

  const margemX = (LARGURA - props.larguraVideo) / 2;
  const margemY = 34;
  const legendas = trechos(segmento.legenda, Math.max(segmento.duracaoFala, 1));
  const legenda = legendas.find(l => t >= l.de && t < l.ate + 0.25) ?? (t < 0.2 ? legendas[0] : null);
  const entrada = interpolate(frame, [0, 5], [0.55, 1], fixo);

  return (
    <AbsoluteFill style={{ backgroundColor: COR.chrome, fontFamily }}>
      {segmento.audio ? <Audio src={staticFile(segmento.audio)} /> : null}
      <div
        style={{
          position: 'absolute',
          left: margemX,
          top: margemY,
          width: props.larguraVideo,
          height: props.alturaVideo,
          overflow: 'hidden',
          opacity: entrada,
          outline: '1px solid #23232F',
        }}
      >
        <div style={{ width: '100%', height: '100%', transform: `scale(${escala})`, transformOrigin: `${origem.x}px ${origem.y}px` }}>
          <Img
            src={staticFile(`${segmento.quadros.pasta}/${String(quadro).padStart(5, '0')}.jpg`)}
            style={{ width: props.larguraVideo, height: props.alturaVideo, display: 'block' }}
          />
          {segmento.destaques.map((d, i) => {
            const o = interpolate(t, [d.t, d.t + 0.25, d.t + d.dur - 0.3, d.t + d.dur], [0, 1, 1, 0], fixo);
            const folga = interpolate(t, [d.t, d.t + 0.35], [14, 6], { ...fixo, easing: suave });
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: d.x - folga,
                  top: d.y - folga,
                  width: d.w + folga * 2,
                  height: d.h + folga * 2,
                  border: `3px solid ${COR.acao}`,
                  backgroundColor: 'rgba(26,71,247,0.10)',
                  opacity: o,
                }}
              />
            );
          })}
          {segmento.cliques.map((c, i) => {
            const p = interpolate(t, [c.t, c.t + 0.55], [0, 1], fixo);
            if (p <= 0 || p >= 1) return null;
            const raio = 10 + p * 34;
            return (
              <div
                key={i}
                style={{
                  position: 'absolute',
                  left: c.x - raio,
                  top: c.y - raio,
                  width: raio * 2,
                  height: raio * 2,
                  borderRadius: '50%',
                  border: `3px solid ${COR.acao}`,
                  opacity: 1 - p,
                }}
              />
            );
          })}
        </div>
      </div>
      <div
        style={{
          position: 'absolute',
          left: margemX,
          width: props.larguraVideo,
          top: margemY + props.alturaVideo,
          bottom: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
          color: COR.branco,
          fontSize: 34,
          fontWeight: 500,
          lineHeight: 1.25,
        }}
      >
        {legenda?.texto ?? ''}
      </div>
    </AbsoluteFill>
  );
};

export const Tutorial: React.FC<PropsTutorial> = props => {
  const { fps } = useVideoConfig();
  const quadros = (s: number) => Math.max(1, Math.round(s * fps));
  return (
    <AbsoluteFill style={{ backgroundColor: COR.preto }}>
      <Series>
        <Series.Sequence durationInFrames={quadros(ABERTURA_S)}>
          <Abertura titulo={props.titulo} variante={props.variante} />
        </Series.Sequence>
        {props.segmentos.map(segmento => (
          <Series.Sequence key={segmento.id} durationInFrames={quadros(segmento.duracao)}>
            <Sequence durationInFrames={quadros(segmento.duracao)}>
              <Trecho segmento={segmento} props={props} />
            </Sequence>
          </Series.Sequence>
        ))}
        <Series.Sequence durationInFrames={quadros(ENCERRAMENTO_S)}>
          <Encerramento texto={props.encerramento} />
        </Series.Sequence>
      </Series>
    </AbsoluteFill>
  );
};
