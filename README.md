# ajuda-TM

Conteúdo de ajuda de todas as telas do painel da The Members: texto, vídeo curto (30 a 60 s) e vídeo longo.
Este repositório é a fonte. O `agent-tm` lê daqui com `php artisan ajuda:sincronizar` e entrega para o painel de ajuda e para a The Members IA.

O formato dos arquivos e da chave de tela está em [CONTRATO.md](CONTRATO.md).

## O que tem aqui

| Caminho | O que é |
|---|---|
| `telas.yml` | Inventário de todas as telas: chave, slug, título, área, prioridade e os arquivos de código de cada uma (`fontes`). |
| `telas/<slug>/texto.md` | O tutorial em texto, com o frontmatter do contrato. |
| `telas/<slug>/roteiro.ts` | O roteiro do vídeo: cada passo tem a fala da narração e a ação na tela. |
| `scripts/` | `verificar`, `narrar`, `gravar`, `montar` e `produzir`. |
| `motion/` | Projeto Remotion: abertura e encerramento da marca, zoom nos cliques, destaques e legendas. |
| `status.json` | Gerado pelo `verificar`: por tela, se tem texto, vídeos e se está desatualizada. |
| `fontes.lock.json` | Último hash registrado do código de cada tela com conteúdo. |
| `saida/` | Gravações, áudios e vídeos gerados. Fora do git. |

## Preparar

```powershell
yarn install
```

```powershell
yarn playwright install ffmpeg
```

Copie `.env.example` para `.env` e preencha. O `.env` nunca vai para o git.

Para gravar, o ambiente local precisa estar no ar: `admin-TM` (porta 3003), `api-TM` (8001) e o Mailpit (8026). O login é automático com o usuário do seed e o código de 6 dígitos lido do Mailpit. A gravação usa o Chrome instalado.

## Uso

```powershell
yarn verificar
```

Compara o código de cada tela com o último hash registrado e escreve `status.json`. Tela com texto cujo código mudou aparece como `DESATUALIZADA`. Também avisa quando um glob de `fontes` não casa com nenhum arquivo.

```powershell
yarn verificar --registrar criar-curso
```

Depois de revisar o texto e o vídeo de uma tela, registra o hash atual (em `fontes.lock.json` e em `fontes_hash` no `telas.yml`). Sem slug, registra todas as telas que têm texto.

```powershell
yarn produzir criar-curso --curto
```

Roda as três etapas em ordem. Cada uma também roda sozinha:

1. `yarn narrar <slug>`: gera um áudio por fala, com a voz configurada no `.env`. Sem a chave, gera só as legendas e avisa; o vídeo sai mudo, com legenda. Fala que não mudou não é gerada de novo.
2. `yarn gravar <slug>`: entra no painel local, roda o roteiro e grava a tela em 1440x900. Cada passo dura o tempo da fala. Se um passo falhar, salva a tela em `saida/<slug>/erro-<passo>.png`.
3. `yarn montar <slug> [--curto] [--longo]`: monta o mp4 em 1920x1080 com o Remotion, mais a capa `.jpg` e a legenda `.srt`.

Um vídeo por vez: gravar e renderizar pesam na máquina.

## Como escrever um roteiro

```ts
import { definirRoteiro } from '../../scripts/lib/roteiro.ts';

export default definirRoteiro({
  chave: 'admin:/content/create/course',
  slug: 'criar-curso',
  titulo: 'Como criar um curso',
  inicio: ({ tenant }) => `/plataformas/edit/${tenant}`,
  passos: [
    {
      id: 'nome',
      fala: 'Digite o nome do curso. É esse nome que o seu aluno vai ver.',
      curto: 'Digite o nome do curso.',
      acao: async ({ page, digitar }) => {
        await digitar(page.locator('#course-name'), 'Confeitaria do Zero');
      },
    },
  ],
});
```

- `fala` entra no vídeo longo. O passo só entra no curto se tiver `curto` (um texto mais enxuto, ou `true` para repetir a fala).
- Use `clicar`, `digitar`, `destacar` e `apontar` em vez de chamar o Playwright direto: eles movem o cursor em ritmo de pessoa e registram onde dar zoom e onde desenhar a moldura.
- `preparar` roda antes de gravar e `limpar` depois, fora do vídeo. Use `limpar` para apagar o que o roteiro criou.
- Regras de texto do contrato: português simples, frases curtas, "você", sem travessão, sem emoji, dados fictícios (Ana Souza, valores redondos). Números difíceis de ler em voz alta vão por extenso na fala.

## Publicar um vídeo

O `montar` deixa os arquivos em `saida/<slug>/`. Suba `curto.mp4`, `curto.jpg`, `longo.mp4` e `longo.jpg` para a hospedagem, em `<AJUDA_VIDEOS_URL_BASE>/<slug>/`. Depois:

```powershell
yarn montar criar-curso --registrar
```

Isso escreve `url`, `poster` e `duracao_s` no frontmatter do `texto.md`. Confira, rode `yarn verificar --registrar criar-curso` e faça o commit. O `agent-tm` pega na próxima sincronização.

## Licença do Remotion

O Remotion é gratuito para pessoas e para empresas de até três funcionários. Empresas maiores precisam da licença paga (remotion.dev/license). Confira antes de usar em produção.

## Painel de status

```powershell
yarn painel
```

Gera `saida/painel/telas.json` a partir do `status.json`. É o arquivo que alimenta o painel "Central de Ajuda: status das telas". A rotina semanal roda `yarn verificar`, depois `yarn painel`, e envia o arquivo para o painel.
