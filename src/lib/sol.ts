const RAD = Math.PI / 180

export interface Sol {
  /** Altura do sol em graus; negativa quando está abaixo do horizonte. */
  elevacao: number
  /** Ângulo horário em graus: -90 perto do nascer, 0 ao meio-dia solar, 90 perto do pôr. */
  anguloHorario: number
}

/** Posição do sol (aproximação da NOAA, erro abaixo de meio grau). */
export function posicaoDoSol(instante: number, lat: number, lon: number): Sol {
  const data = new Date(instante)
  const inicioDoAno = Date.UTC(data.getUTCFullYear(), 0, 1)
  const g = (2 * Math.PI * (instante - inicioDoAno)) / (365.25 * 86_400_000)

  const equacaoDoTempo =
    229.18 *
    (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) -
      0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const declinacao =
    0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) -
    0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)

  const minutosUtc = (instante % 86_400_000) / 60_000
  const minutosSolares = minutosUtc + equacaoDoTempo + 4 * lon
  const anguloHorario = ((((minutosSolares / 4) % 360) + 360) % 360) - 180

  const seno =
    Math.sin(lat * RAD) * Math.sin(declinacao) +
    Math.cos(lat * RAD) * Math.cos(declinacao) * Math.cos(anguloHorario * RAD)
  return { elevacao: Math.asin(seno) / RAD, anguloHorario }
}
