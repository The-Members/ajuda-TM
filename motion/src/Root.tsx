import React from 'react';
import { Composition } from 'remotion';
import { Tutorial } from './Tutorial';
import { ABERTURA_S, ALTURA, ENCERRAMENTO_S, FPS, LARGURA, type PropsTutorial } from './tipos';

/** Exemplo para abrir no Remotion Studio (`yarn workspace ajuda-tm-motion studio`) sem ter gravação. */
const exemplo: PropsTutorial = {
  titulo: 'Como criar um curso',
  variante: 'curto',
  larguraVideo: 1440,
  alturaVideo: 900,
  segmentos: [],
  encerramento: 'Ficou com dúvida? Abra a Ajuda no topo da tela.',
};

export const Root: React.FC = () => (
  <Composition
    id="Tutorial"
    component={Tutorial}
    width={LARGURA}
    height={ALTURA}
    fps={FPS}
    durationInFrames={Math.round((ABERTURA_S + ENCERRAMENTO_S) * FPS)}
    defaultProps={exemplo}
    calculateMetadata={({ props }) => {
      const quadros = (s: number) => Math.max(1, Math.round(s * FPS));
      return {
        durationInFrames: quadros(ABERTURA_S) + props.segmentos.reduce((s, x) => s + quadros(x.duracao), 0) + quadros(ENCERRAMENTO_S),
      };
    }}
  />
);
