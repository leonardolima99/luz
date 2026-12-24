import { BIOMAS, type Bioma } from './biomas'
import type { Momento, Previsao } from './clima'

export const INFORMACOES = [
  { id: 'sensacao', nome: 'Sensação térmica' },
  { id: 'extremos', nome: 'Máxima e mínima' },
  { id: 'chuva', nome: 'Chance de chuva' },
  { id: 'umidade', nome: 'Umidade do ar' },
  { id: 'uv', nome: 'Índice UV' },
  { id: 'sol', nome: 'Nascer e pôr do sol' },
] as const

export type Informacao = (typeof INFORMACOES)[number]['id']

export interface Opcoes {
  bioma: Bioma
  informacoes: Informacao[]
}

const CHAVE = 'luz:opcoes'

/** Aceita só valores conhecidos: o que está salvo pode ser de outra versão do app. */
export function lerOpcoes(texto: string | null): Opcoes {
  let salvo: Partial<Opcoes> | null = null
  try {
    salvo = JSON.parse(texto ?? 'null')
  } catch {
    // Texto corrompido: volta ao padrão.
  }
  const marcadas = salvo?.informacoes
  return {
    bioma: BIOMAS.find(({ id }) => id === salvo?.bioma)?.id ?? 'deserto',
    informacoes: INFORMACOES.map(({ id }) => id).filter((id) => !Array.isArray(marcadas) || marcadas.includes(id)),
  }
}

export const opcoesSalvas = () => lerOpcoes(localStorage.getItem(CHAVE))
export const salvarOpcoes = (o: Opcoes) => localStorage.setItem(CHAVE, JSON.stringify(o))

export function nivelUv(uv: number): string {
  if (uv < 3) return 'baixo'
  if (uv < 6) return 'moderado'
  if (uv < 8) return 'alto'
  if (uv < 11) return 'muito alto'
  return 'extremo'
}

/** Linhas a mostrar na tela; medida que a previsão não trouxe fica de fora. */
export function detalhar(p: Previsao, m: Momento, escolhidas: Informacao[]) {
  const uv = Math.round(m.uv)
  const linhas: Record<Informacao, [nome: string, valor: string, existe: boolean]> = {
    sensacao: ['Sensação', `${Math.round(m.sensacao)}°`, Number.isFinite(m.sensacao)],
    extremos: ['Máx. e mín.', `${Math.round(Math.max(...p.temperatura))}° / ${Math.round(Math.min(...p.temperatura))}°`, true],
    chuva: ['Chance de chuva', `${Math.round(m.chanceDeChuva)}%`, Number.isFinite(m.chanceDeChuva)],
    umidade: ['Umidade', `${Math.round(m.umidade)}%`, Number.isFinite(m.umidade)],
    uv: ['UV', `${uv}, ${nivelUv(uv)}`, Number.isFinite(m.uv)],
    sol: ['Sol', p.sol ? `${p.sol.nasce} às ${p.sol.poe}` : '', p.sol !== null],
  }
  return escolhidas.filter((id) => linhas[id][2]).map((id) => ({ id, nome: linhas[id][0], valor: linhas[id][1] }))
}
