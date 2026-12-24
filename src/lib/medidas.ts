import type { Momento, Previsao } from './clima'
import type { Escala } from './curva'
import type { Informacao } from './opcoes'

export type IdMedida = 'temperatura' | 'sensacao' | 'chuva' | 'umidade' | 'uv' | 'vento'

export interface Medida {
  id: IdMedida
  nome: string
  valor: string
  complemento?: string
  /** Uma posição por hora, das 00h às 24h. */
  serie: number[]
  escala: Escala
  formatar: (v: number) => string
}

export function nivelUv(uv: number): string {
  if (uv < 3) return 'baixo'
  if (uv < 6) return 'moderado'
  if (uv < 8) return 'alto'
  if (uv < 11) return 'muito alto'
  return 'extremo'
}

const inteiro = (v: number) => String(Math.round(v))
const graus = (v: number) => `${inteiro(v)}°`
const porcento = (v: number) => `${inteiro(v)}%`

/** Medidas a mostrar. Temperatura e vento sempre aparecem; a que a previsão não trouxe inteira fica de fora. */
export function medidasDoDia(p: Previsao, m: Momento, escolhidas: Informacao[]): Medida[] {
  const todas: Medida[] = [
    { id: 'temperatura', nome: 'Temperatura', valor: graus(m.temperatura), serie: p.temperatura, escala: { faixa: 4 }, formatar: graus },
    { id: 'sensacao', nome: 'Sensação', valor: graus(m.sensacao), serie: p.sensacao, escala: { faixa: 4 }, formatar: graus },
    { id: 'chuva', nome: 'Chuva', valor: porcento(m.chanceDeChuva), serie: p.chanceDeChuva, escala: { teto: 100 }, formatar: porcento },
    { id: 'umidade', nome: 'Umidade', valor: porcento(m.umidade), serie: p.umidade, escala: { faixa: 30 }, formatar: porcento },
    { id: 'uv', nome: 'UV', valor: inteiro(m.uv), complemento: nivelUv(Math.round(m.uv)), serie: p.uv, escala: { teto: 11 }, formatar: inteiro },
    { id: 'vento', nome: 'Vento', valor: inteiro(m.vento), complemento: 'km/h', serie: p.vento, escala: { teto: 20 }, formatar: (v) => `${inteiro(v)} km/h` },
  ]
  return todas.filter(
    ({ id, serie }) =>
      (id === 'temperatura' || id === 'vento' || escolhidas.includes(id)) && serie.every((v) => Number.isFinite(v)),
  )
}

/** Horas do maior e do menor valor do dia; o menor não é notícia nas medidas que partem do zero. */
export function extremos({ serie, escala, formatar }: Medida): { hora: number; texto: string }[] {
  const max = Math.max(...serie)
  const min = Math.min(...serie)
  if (formatar(max) === formatar(min)) return []
  return (escala.teto === undefined ? [max, min] : [max]).map((v) => ({ hora: serie.indexOf(v), texto: formatar(v) }))
}
