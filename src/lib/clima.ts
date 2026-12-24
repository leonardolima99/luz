import type { Sol } from './sol'

export interface Lugar {
  nome: string
  regiao: string
  lat: number
  lon: number
}

export interface Previsao {
  /** Deslocamento do fuso do lugar em relação ao UTC, em segundos. */
  fuso: number
  /** Meia-noite local do primeiro dia da série, em ms UTC. */
  inicio: number
  // Uma posição por hora, das 00h às 24h (25 valores).
  temperatura: number[]
  codigo: number[]
  nuvens: number[]
  vento: number[]
  sensacao: number[]
  umidade: number[]
  chanceDeChuva: number[]
  uv: number[]
  /** Horários locais (HH:MM); nulo quando o sol não nasce ou não se põe no dia. */
  sol: { nasce: string; poe: string } | null
}

export interface Momento {
  temperatura: number
  codigo: number
  nuvens: number
  vento: number
  // NaN quando a previsão não traz a medida.
  sensacao: number
  umidade: number
  chanceDeChuva: number
  uv: number
}

export const ATINS: Lugar = { nome: 'Atins', regiao: 'Maranhão', lat: -2.57017, lon: -42.74229 }

async function buscarJson(url: string, sinal?: AbortSignal) {
  const resposta = await fetch(url, { signal: sinal })
  if (!resposta.ok) throw new Error(`Open-Meteo respondeu ${resposta.status}`)
  return resposta.json()
}

export async function buscarPrevisao(lugar: Lugar, sinal?: AbortSignal): Promise<Previsao> {
  const parametros = new URLSearchParams({
    latitude: String(lugar.lat),
    longitude: String(lugar.lon),
    hourly:
      'temperature_2m,weather_code,cloud_cover,wind_speed_10m,apparent_temperature,relative_humidity_2m,precipitation_probability,uv_index',
    daily: 'sunrise,sunset,daylight_duration',
    timezone: 'auto',
    forecast_days: '2',
  })
  const d = await buscarJson(`https://api.open-meteo.com/v1/forecast?${parametros}`, sinal)
  const h = d.hourly
  const luzDoDia = d.daily.daylight_duration[0]
  return {
    fuso: d.utc_offset_seconds,
    inicio: Date.parse(`${h.time[0]}:00Z`) - d.utc_offset_seconds * 1000,
    temperatura: h.temperature_2m.slice(0, 25),
    codigo: h.weather_code.slice(0, 25),
    nuvens: h.cloud_cover.slice(0, 25),
    vento: h.wind_speed_10m.slice(0, 25),
    sensacao: h.apparent_temperature.slice(0, 25),
    umidade: h.relative_humidity_2m.slice(0, 25),
    chanceDeChuva: h.precipitation_probability.slice(0, 25),
    uv: h.uv_index.slice(0, 25),
    sol:
      luzDoDia > 0 && luzDoDia < 86_400
        ? { nasce: d.daily.sunrise[0].slice(11, 16), poe: d.daily.sunset[0].slice(11, 16) }
        : null,
  }
}

export async function buscarLugares(texto: string, sinal?: AbortSignal): Promise<Lugar[]> {
  const parametros = new URLSearchParams({ name: texto, language: 'pt', count: '10' })
  const d = await buscarJson(`https://geocoding-api.open-meteo.com/v1/search?${parametros}`, sinal)
  const lugares: Lugar[] = (d.results ?? []).map((r: Record<string, any>) => ({
    nome: r.name,
    regiao: r.country_code === 'BR' ? (r.admin1 ?? r.country) : (r.country ?? r.admin1 ?? ''),
    lat: r.latitude,
    lon: r.longitude,
  }))
  // Homônimos na mesma região são indistinguíveis na lista: fica o mais relevante.
  const vistos = new Map<string, Lugar>()
  for (const l of lugares) {
    const chave = `${l.nome}|${l.regiao}`
    if (!vistos.has(chave)) vistos.set(chave, l)
  }
  return [...vistos.values()].slice(0, 6)
}

/** Hora do dia (0 a 24, com fração) no fuso do lugar. */
export function horaLocal(instante: number, fuso: number): number {
  return (((instante / 1000 + fuso) % 86_400) + 86_400) % 86_400 / 3600
}

export function interpolar(serie: (number | null)[], hora: number): number {
  const i = Math.min(Math.floor(hora), serie.length - 2)
  const [a, b] = [serie[i] ?? NaN, serie[i + 1] ?? NaN]
  return a + (b - a) * (hora - i)
}

export function noMomento(p: Previsao, hora: number): Momento {
  return {
    temperatura: interpolar(p.temperatura, hora),
    nuvens: interpolar(p.nuvens, hora),
    vento: interpolar(p.vento, hora),
    sensacao: interpolar(p.sensacao, hora),
    umidade: interpolar(p.umidade, hora),
    chanceDeChuva: interpolar(p.chanceDeChuva, hora),
    uv: interpolar(p.uv, hora),
    // O código é uma categoria: vale o da hora cheia corrente.
    codigo: p.codigo[Math.floor(Math.min(hora, 24))],
  }
}

/** Intensidade da chuva de 0 a 1, a partir do código WMO. */
export function chuva(codigo: number): number {
  if (codigo >= 95) return 1
  if ([65, 67, 82].includes(codigo)) return 0.9
  if ([63, 66, 81].includes(codigo)) return 0.6
  if ([61, 80].includes(codigo)) return 0.4
  if (codigo >= 51 && codigo <= 57) return 0.2
  return 0
}

export function descrever(codigo: number, nuvens: number, sol: Sol): string {
  if (codigo >= 95) return 'Tempestade'
  if ((codigo >= 71 && codigo <= 77) || codigo === 85 || codigo === 86) return 'Neve'
  if (codigo >= 80 && codigo <= 82) return 'Pancadas de chuva'
  if (codigo >= 61 && codigo <= 67) return 'Chuva'
  if (codigo >= 51 && codigo <= 57) return 'Garoa'
  if (codigo === 45 || codigo === 48) return 'Neblina'

  const tarde = sol.anguloHorario > 0
  if (sol.elevacao > -0.8 && sol.elevacao < 7) return tarde ? 'Sol se pondo' : 'Sol nascendo'
  if (sol.elevacao <= -0.8 && sol.elevacao > -8) return tarde ? 'Anoitecendo' : 'Amanhecendo'

  const noite = sol.elevacao < 0
  if (nuvens > 80) return noite ? 'Noite nublada' : 'Nublado'
  if (nuvens > 35) return noite ? 'Noite com nuvens' : 'Sol entre nuvens'
  return noite ? 'Noite limpa' : 'Céu limpo'
}
