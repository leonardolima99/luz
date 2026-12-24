/** Curva suave que passa por todos os pontos (Catmull-Rom). */
export function suavizar(serie: number[], x: number): number {
  const fim = serie.length - 1
  const i = Math.max(0, Math.min(Math.floor(x), fim - 1))
  const t = x - i
  const p0 = serie[Math.max(i - 1, 0)]
  const p1 = serie[i]
  const p2 = serie[i + 1]
  const p3 = serie[Math.min(i + 2, fim)]
  return (
    0.5 *
    (2 * p1 + (p2 - p0) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t +
      (3 * p1 - p0 - 3 * p2 + p3) * t * t * t)
  )
}

/** Com `teto`, a base é o zero; sem ele, a curva se ajusta ao dia e cobre ao menos `faixa`. */
export interface Escala {
  teto?: number
  faixa?: number
}

/** Converte uma medida em alturas de 0 (topo) a 1 (base). */
export function normalizar(serie: number[], { teto, faixa = 0 }: Escala): number[] {
  const min = Math.min(...serie)
  const max = Math.max(...serie)
  if (teto !== undefined) return serie.map((v) => 1 - v / Math.max(max, teto))
  // Num dia quase constante, evita transformar décimos de grau em montanhas.
  const amplitude = Math.max(max - min, faixa)
  const meio = (max + min) / 2
  return serie.map((v) => 0.5 - (v - meio) / amplitude)
}

export function caminho(alturas: number[], largura: number, altura: number): string {
  const passos = (alturas.length - 1) * 5
  let d = ''
  for (let i = 0; i <= passos; i++) {
    const x = i / 5
    d += `${i ? 'L' : 'M'}${((x / (alturas.length - 1)) * largura).toFixed(2)} ${(suavizar(alturas, x) * altura).toFixed(2)}`
  }
  return d
}
