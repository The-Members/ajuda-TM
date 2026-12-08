/** Formato de um guia da central de ajuda (um arquivo em `guias/<idioma>/<area>/<slug>.yml`). */

export interface Marca {
  letra: string;
  /** Posição e tamanho em porcentagem do print (0 a 100). */
  esquerda: number;
  topo: number;
  largura: number;
  altura: number;
}

export interface Passo {
  /** Título do passo, com o nome exato do botão em <strong>. */
  titulo: string;
  /** Onde fica na tela, no formato `Menu › Área › Aba`. */
  onde: string | null;
  blocos: Bloco[];
}

export type Bloco =
  | { tipo: 'texto'; html: string }
  | { tipo: 'subtitulo'; html: string }
  | { tipo: 'lista'; ordenada: boolean; itens: string[] }
  | { tipo: 'sequencia'; itens: string[] }
  | { tipo: 'passos'; itens: Passo[] }
  | { tipo: 'aviso'; estilo: string; html: string }
  | { tipo: 'duvidas'; itens: Array<{ pergunta: string; html: string }> }
  | { tipo: 'detalhe'; titulo: string; html: string }
  | {
      tipo: 'figura';
      /** Caminho do print sem idioma nem extensão, por exemplo `criar-curso/1`. */
      imagem: string;
      formato: string;
      alt: string;
      largura: number;
      altura: number;
      marcas: Marca[];
      legenda: Array<{ letra: string; html: string }>;
    }
  | { tipo: 'tabela'; cabecalho: string[]; linhas: string[][] }
  | { tipo: 'pilares'; itens: Array<{ titulo: string; html: string }> }
  | { tipo: 'estados'; itens: Array<{ estilo: string; titulo: string; itens: string[] }> };

export interface Secao {
  id: string;
  rotulo: string | null;
  titulo: string;
  nota: string | null;
  blocos: Bloco[];
}

export interface Guia {
  /** `area/slug`, igual ao caminho do guia na central. */
  slug: string;
  area: string;
  idioma: string;
  titulo: string;
  resumo: string;
  resumo_busca: string | null;
  palavras_chave: string[];
  fatos: string[];
  atualizado_em: string | null;
  secoes: Secao[];
  relacionados: string[];
}
