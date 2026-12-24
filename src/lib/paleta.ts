type Cor = [number, number, number]

export interface Paleta {
  topo: Cor
  meio: Cor
  horizonte: Cor
  brilho: Cor
  luz: Cor
  sombra: Cor
  fundo: Cor
}

const hex = (h: string): Cor => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as Cor
const CAMPOS = ['topo', 'meio', 'horizonte', 'brilho', 'luz', 'sombra', 'fundo'] as const

// Uma linha por altura do sol (graus). A de 3° é a referência visual do app.
const QUADROS: [number, ...string[]][] = [
  //     topo       meio       horizonte  brilho     luz        sombra     fundo
  [-16, '#090d26', '#18204a', '#343f70', '#c9d5f5', '#7480b0', '#262c55', '#0e1130'],
  [-7, '#1a1845', '#51366b', '#b0687a', '#e09a78', '#80567c', '#442d56', '#1f1838'],
  [-1, '#35225a', '#935573', '#e29a5c', '#f8cf96', '#d08f6c', '#7c4256', '#37213f'],
  [3, '#40265c', '#b0708a', '#e8b661', '#f9e8b8', '#f5c27c', '#b0605c', '#4a2943'],
  [12, '#46609f', '#b7a3ae', '#f1d6a0', '#fff1cd', '#f7d196', '#ad6d62', '#5c3a50'],
  [30, '#2565aa', '#7badd0', '#e3dcc6', '#fffaea', '#f0d09a', '#ac7657', '#6b4342'],
  [60, '#1b5ca6', '#66a3d2', '#cfdfe0', '#ffffff', '#edcf9c', '#b07f5b', '#744c42'],
]

const misturar = (a: Cor, b: Cor, t: number) => a.map((v, i) => v + (b[i] - v) * t) as Cor

export function paletaDoCeu(elevacao: number, nuvens: number, chuva: number): Paleta {
  const e = Math.max(QUADROS[0][0], Math.min(elevacao, QUADROS.at(-1)![0]))
  const i = Math.max(1, QUADROS.findIndex(([grau]) => grau >= e))
  const [a, b] = [QUADROS[i - 1], QUADROS[i]]
  const t = (e - a[0]) / (b[0] - a[0])

  // Céu fechado perde cor; com chuva, também escurece.
  const cinza = Math.min(1, Math.max(0, (nuvens - 55) / 45) * 0.45 + chuva * 0.4)
  const escuro = 1 - chuva * 0.28
  const paleta = {} as Paleta
  CAMPOS.forEach((campo, c) => {
    const cor = misturar(hex(a[c + 1] as string), hex(b[c + 1] as string), t)
    const l = cor[0] * 0.3 + cor[1] * 0.55 + cor[2] * 0.15
    paleta[campo] = misturar(cor, [l * 0.94, l * 0.98, l * 1.08], cinza).map((v) => v * escuro) as Cor
  })
  return paleta
}
