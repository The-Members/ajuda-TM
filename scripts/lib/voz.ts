/**
 * Provedores de voz por IA atrás de uma interface só.
 * Trocar de provedor é mudar AJUDA_VOZ_PROVEDOR no .env; o resto do pipeline não muda.
 */

export interface AudioGerado {
  bytes: Buffer;
  extensao: 'mp3' | 'wav';
  duracao_s: number;
}

export interface ProvedorDeVoz {
  nome: string;
  voz: string;
  sintetizar(texto: string): Promise<AudioGerado>;
}

async function exigirOk(resposta: Response, provedor: string): Promise<void> {
  if (resposta.ok) return;
  const corpo = (await resposta.text()).slice(0, 300);
  throw new Error(`${provedor} respondeu ${resposta.status}: ${corpo}`);
}

/** ElevenLabs: mp3 a 128 kbps constantes, então a duração sai do tamanho do arquivo. */
function elevenlabs(chave: string): ProvedorDeVoz {
  const voz = process.env.ELEVENLABS_VOICE_ID;
  if (!voz) throw new Error('Defina ELEVENLABS_VOICE_ID no .env (o id da voz escolhida no painel da ElevenLabs).');
  const modelo = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';
  return {
    nome: 'elevenlabs',
    voz,
    async sintetizar(texto) {
      const resposta = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voz}?output_format=mp3_44100_128`, {
        method: 'POST',
        headers: { 'xi-api-key': chave, 'content-type': 'application/json', accept: 'audio/mpeg' },
        body: JSON.stringify({
          text: texto,
          model_id: modelo,
          language_code: 'pt',
          voice_settings: { stability: 0.5, similarity_boost: 0.75, style: 0, use_speaker_boost: true },
        }),
      });
      await exigirOk(resposta, 'ElevenLabs');
      const bytes = Buffer.from(await resposta.arrayBuffer());
      return { bytes, extensao: 'mp3', duracao_s: (bytes.length * 8) / 128000 };
    },
  };
}

/** OpenAI: pede PCM cru (24 kHz, 16 bits, mono) e monta o WAV aqui, assim a duração é exata. */
function openai(chave: string): ProvedorDeVoz {
  const voz = process.env.OPENAI_TTS_VOICE || 'nova';
  const modelo = process.env.OPENAI_TTS_MODEL || 'gpt-4o-mini-tts';
  return {
    nome: 'openai',
    voz,
    async sintetizar(texto) {
      const resposta = await fetch('https://api.openai.com/v1/audio/speech', {
        method: 'POST',
        headers: { authorization: `Bearer ${chave}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          model: modelo,
          voice: voz,
          input: texto,
          response_format: 'pcm',
          instructions: 'Fale em português do Brasil, com tom calmo, claro e próximo, como quem ensina um colega.',
        }),
      });
      await exigirOk(resposta, 'OpenAI');
      const pcm = Buffer.from(await resposta.arrayBuffer());
      const taxa = 24000;
      const cabecalho = Buffer.alloc(44);
      cabecalho.write('RIFF', 0);
      cabecalho.writeUInt32LE(36 + pcm.length, 4);
      cabecalho.write('WAVEfmt ', 8);
      cabecalho.writeUInt32LE(16, 16);
      cabecalho.writeUInt16LE(1, 20);
      cabecalho.writeUInt16LE(1, 22);
      cabecalho.writeUInt32LE(taxa, 24);
      cabecalho.writeUInt32LE(taxa * 2, 28);
      cabecalho.writeUInt16LE(2, 32);
      cabecalho.writeUInt16LE(16, 34);
      cabecalho.write('data', 36);
      cabecalho.writeUInt32LE(pcm.length, 40);
      return { bytes: Buffer.concat([cabecalho, pcm]), extensao: 'wav', duracao_s: pcm.length / (taxa * 2) };
    },
  };
}

/**
 * Devolve o provedor configurado, ou `null` quando falta a chave (o pipeline segue só com legendas).
 * AJUDA_VOZ_PROVEDOR: `elevenlabs` (padrão) ou `openai`.
 */
export function provedorDeVoz(): ProvedorDeVoz | null {
  const nome = (process.env.AJUDA_VOZ_PROVEDOR || 'elevenlabs').toLowerCase();
  if (nome === 'elevenlabs') {
    return process.env.ELEVENLABS_API_KEY ? elevenlabs(process.env.ELEVENLABS_API_KEY) : null;
  }
  if (nome === 'openai') {
    return process.env.OPENAI_API_KEY ? openai(process.env.OPENAI_API_KEY) : null;
  }
  throw new Error(`AJUDA_VOZ_PROVEDOR desconhecido: ${nome}. Use elevenlabs ou openai.`);
}

export function chaveQueFalta(): string {
  return (process.env.AJUDA_VOZ_PROVEDOR || 'elevenlabs').toLowerCase() === 'openai' ? 'OPENAI_API_KEY' : 'ELEVENLABS_API_KEY';
}
