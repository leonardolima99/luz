import { describe, expect, it } from 'vitest'
import { ATINS, chuva, descrever, horaLocal, noMomento, type Previsao } from './clima'
import { normalizar, suavizar } from './curva'
import { detalhar, lerOpcoes, nivelUv } from './opcoes'
import { posicaoDoSol } from './sol'

const as = (iso: string) => Date.parse(iso)

const previsaoDe = (serie: number[]): Previsao => ({
  fuso: 0, inicio: 0, temperatura: serie, codigo: serie, nuvens: serie, vento: serie,
  sensacao: serie, umidade: serie, chanceDeChuva: serie, uv: serie, sol: { nasce: '05:35', poe: '17:58' },
})

describe('sol', () => {
  it('se põe em Atins por volta das 18h em dezembro', () => {
    const antes = posicaoDoSol(as('2026-12-23T17:45:00-03:00'), ATINS.lat, ATINS.lon)
    const depois = posicaoDoSol(as('2026-12-23T18:15:00-03:00'), ATINS.lat, ATINS.lon)
    expect(antes.elevacao).toBeGreaterThan(0)
    expect(antes.anguloHorario).toBeGreaterThan(80)
    expect(depois.elevacao).toBeLessThan(0)
  })

  it('não se põe em Tromsø no verão nem nasce no inverno', () => {
    expect(posicaoDoSol(as('2026-06-21T23:00:00Z'), 69.6, 18.9).elevacao).toBeGreaterThan(0)
    expect(posicaoDoSol(as('2026-12-21T11:00:00Z'), 69.6, 18.9).elevacao).toBeLessThan(0)
  })
})

describe('clima', () => {
  it('calcula a hora local em fusos positivos, negativos e quebrados', () => {
    const t = as('2026-12-23T22:00:00Z')
    expect(horaLocal(t, -3 * 3600)).toBe(19)
    expect(horaLocal(t, 5.5 * 3600)).toBe(3.5)
  })

  it('interpola as medidas e mantém o código da hora corrente, inclusive às 24h', () => {
    const serie = Array.from({ length: 25 }, (_, i) => i)
    const p = previsaoDe(serie)
    expect(noMomento(p, 17.5)).toMatchObject({ temperatura: 17.5, nuvens: 17.5, vento: 17.5, uv: 17.5, codigo: 17 })
    expect(noMomento(p, 24).temperatura).toBe(24)
  })

  it('descreve o momento, com a chuva acima da posição do sol', () => {
    const poente = { elevacao: 3, anguloHorario: 87 }
    expect(descrever(0, 10, poente)).toBe('Sol se pondo')
    expect(descrever(0, 10, { ...poente, anguloHorario: -87 })).toBe('Sol nascendo')
    expect(descrever(63, 90, poente)).toBe('Chuva')
    expect(descrever(0, 0, { elevacao: -40, anguloHorario: 170 })).toBe('Noite limpa')
    expect(chuva(0)).toBe(0)
    expect(chuva(95)).toBe(1)
  })
})

describe('opções', () => {
  it('ignora valores salvos que não existem mais e texto corrompido', () => {
    expect(lerOpcoes('{"bioma":"vulcao","informacoes":["uv","mare"]}')).toEqual({ bioma: 'deserto', informacoes: ['uv'] })
    expect(lerOpcoes('{"bioma":"lago","informacoes":[]}')).toEqual({ bioma: 'lago', informacoes: [] })
    expect(lerOpcoes('{quebrado').informacoes).toHaveLength(6)
    expect(lerOpcoes(null).bioma).toBe('deserto')
  })

  it('mostra só o que foi escolhido e o que a previsão trouxe', () => {
    const serie = Array.from({ length: 25 }, (_, i) => i)
    const p = { ...previsaoDe(serie), uv: Array(25).fill(null), sol: null }
    const linhas = detalhar(p, noMomento(p, 12), ['extremos', 'chuva', 'uv', 'sol'])
    expect(linhas.map((l) => l.valor)).toEqual(['24° / 0°', '12%'])
    expect([2, 3, 7, 10, 11].map(nivelUv)).toEqual(['baixo', 'moderado', 'alto', 'muito alto', 'extremo'])
  })
})

describe('curva', () => {
  it('passa pelos pontos e coloca a máxima no topo', () => {
    const alturas = normalizar([24, 28, 32, 26])
    expect(alturas[2]).toBe(0)
    expect(alturas[0]).toBe(1)
    expect(suavizar(alturas, 1)).toBeCloseTo(alturas[1])
    expect(suavizar(alturas, 3)).toBeCloseTo(alturas[3])
  })

  it('não exagera um dia de temperatura constante', () => {
    expect(normalizar([20, 20, 20])).toEqual([0.5, 0.5, 0.5])
  })
})
