import { BIOMAS, type Bioma } from './biomas'
import { paletaDoCeu } from './paleta'
import { COMPOSICAO, paisagem, VERTICE } from './shaders'
import type { Sol } from './sol'

export interface EstadoDaCena {
  bioma: Bioma
  sol: Sol
  /** 0 a 100 */
  nuvens: number
  /** 0 a 1 */
  chuva: number
  /** km/h */
  vento: number
}

const RAD = Math.PI / 180
const LARGURA_MAXIMA = 2000
const INTERVALO = 1000 / 30
/** A versão nítida sai em faixas, uma por quadro, para não travar a tela. */
const FAIXAS = 24
/** Em repouso só nuvens e estrelas se mexem, devagar: 10 quadros por segundo bastam. */
const INTERVALO_REPOUSO = 1000 / 10

const degrau = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** Coloca o astro no quadro: nasce no centro, cruza por cima, se põe à direita. */
function astro({ elevacao, anguloHorario }: Sol) {
  const noite = degrau(-3, -11, elevacao)
  const deLua = elevacao < -5.5
  let lado: number
  let altura: number
  if (deLua) {
    const h = anguloHorario > 0 ? anguloHorario - 180 : anguloHorario + 180
    lado = Math.max(-1, Math.min(1, h / 90))
    altura = 13.5 * Math.cos(Math.max(-90, Math.min(90, h)) * RAD) + 1
  } else {
    lado = Math.max(-1.1, Math.min(1.1, anguloHorario / 90))
    altura = elevacao + 1.2
  }
  const a = altura * RAD
  // O percurso começa no centro do quadro para não passar atrás da temperatura.
  const azimute = 0.19 + 0.23 * lado
  // A troca de sol para lua acontece com a luz direta apagada.
  const forca = deLua ? degrau(-5.5, -12, elevacao) * 0.7 : degrau(-5.5, 1, elevacao)
  return {
    noite,
    lado,
    forca,
    direcao: [Math.sin(azimute) * Math.cos(a), Math.sin(a), Math.cos(azimute) * Math.cos(a)],
  }
}

export function criarCena(tela: HTMLCanvasElement, aoDesenhar: () => void) {
  const contexto = tela.getContext('webgl2', { antialias: false, alpha: false })
  if (!contexto) return null
  const gl = contexto

  function programa(fragmento: string) {
    const p = gl.createProgram()!
    for (const [tipo, fonte] of [[gl.VERTEX_SHADER, VERTICE], [gl.FRAGMENT_SHADER, fragmento]] as const) {
      const s = gl.createShader(tipo)!
      gl.shaderSource(s, fonte)
      gl.compileShader(s)
      gl.attachShader(p, s)
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) {
        throw new Error(gl.getShaderInfoLog(s) ?? 'Falha ao compilar o shader')
      }
    }
    gl.linkProgram(p)
    const cache = new Map<string, WebGLUniformLocation | null>()
    return {
      p,
      u: (nome: string) => {
        if (!cache.has(nome)) cache.set(nome, gl.getUniformLocation(p, nome))
        return cache.get(nome)!
      },
    }
  }

  const composicao = programa(COMPOSICAO)
  gl.bindVertexArray(gl.createVertexArray())
  // Dois pares (paisagem, onde há água): um na tela enquanto o outro é desenhado.
  const pares = [0, 1].map(() => [0, 1].map(() => {
    const textura = gl.createTexture()
    gl.activeTexture(gl.TEXTURE2)
    gl.bindTexture(gl.TEXTURE_2D, textura)
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ]) gl.texParameteri(gl.TEXTURE_2D, k, v)
    return textura
  }))
  let naTela = 0
  const quadro = gl.createFramebuffer()
  // Cada paisagem só é compilada quando aparece pela primeira vez.
  const paisagens = new Map<Bioma, ReturnType<typeof programa>>()
  function paisagemAtual() {
    const { bioma } = pintado!
    if (!paisagens.has(bioma)) paisagens.set(bioma, programa(paisagem(bioma)))
    return paisagens.get(bioma)!
  }

  const semMovimento = matchMedia('(prefers-reduced-motion: reduce)')
  let estado: EstadoDaCena | null = null
  /** Estado com que a paisagem atual foi desenhada. */
  let pintado: EstadoDaCena | null = null
  let faixa = 0
  let tempo = 0
  let deriva = 3
  let ultimo = 0
  let mudouEm = 0
  let pendente: 'nada' | 'rascunho' | 'final' = 'nada'
  let sujo = true
  let id = 0
  let espera = 0

  const dados = () => BIOMAS.find(({ id }) => id === pintado!.bioma)!

  function uniformes({ p, u }: ReturnType<typeof programa>, largura: number, altura: number, { sol, nuvens, chuva }: EstadoDaCena) {
    const cores = paletaDoCeu(sol.elevacao, nuvens, chuva)
    const a = astro(sol)
    gl.useProgram(p)
    gl.uniform2f(u('uTela'), largura, altura)
    gl.uniform3fv(u('uAstro'), a.direcao)
    gl.uniform1f(u('uNoite'), a.noite)
    gl.uniform1f(u('uForca'), a.forca * (1 - 0.45 * degrau(50, 100, nuvens)) * (1 - 0.6 * chuva))
    gl.uniform3fv(u('uTopo'), cores.topo)
    gl.uniform3fv(u('uMeio'), cores.meio)
    gl.uniform3fv(u('uHorizonte'), cores.horizonte)
    gl.uniform3fv(u('uBrilho'), cores.brilho)
    gl.uniform3fv(u('uLuz'), cores.luz)
    gl.uniform3fv(u('uSombra'), cores.sombra)
    gl.uniform3fv(u('uFundo'), cores.fundo)
    gl.uniform1f(u('uCamera'), dados().camera)
  }

  /** Desenha uma faixa da paisagem fora da tela; na última, troca com a que está visível. */
  function desenharPaisagem(final: boolean) {
    const faixas = final ? FAIXAS : 1
    const atual = paisagemAtual()
    const escala = final ? 1 : (dados().rascunho ?? 0.5)
    const largura = Math.max(1, Math.round(tela.width * escala))
    const altura = Math.max(1, Math.round(tela.height * escala))
    gl.bindFramebuffer(gl.FRAMEBUFFER, quadro)
    if (faixa === 0) pares[1 - naTela].forEach((textura, i) => {
      gl.activeTexture(gl.TEXTURE2)
      gl.bindTexture(gl.TEXTURE_2D, textura)
      if (i) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, largura, altura, 0, gl.RED, gl.UNSIGNED_BYTE, null)
      else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, largura, altura, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, textura, 0)
    })
    gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1])
    gl.viewport(0, 0, largura, altura)
    uniformes(atual, largura, altura, pintado!)
    gl.uniform1f(atual.u('uLado'), astro(pintado!.sol).lado)
    gl.uniform1i(atual.u('uAmostras'), final ? 4 : 1)
    const de = Math.round((altura * faixa) / faixas)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(0, de, largura, Math.round((altura * (faixa + 1)) / faixas) - de)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.SCISSOR_TEST)
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    faixa = (faixa + 1) % faixas
    if (faixa > 0) return false
    naTela = 1 - naTela
    return true
  }

  function passo(agora: number) {
    if (!document.hidden) desenhar(agora)
    agendar()
  }

  /** Ritmo cheio com chuva ou luz mudando; fora isso, dorme entre os quadros. */
  function agendar() {
    clearTimeout(espera)
    cancelAnimationFrame(id)
    const agitado = pendente !== 'nada' || (estado !== null && estado.chuva > 0 && !semMovimento.matches)
    if (agitado) id = requestAnimationFrame(passo)
    else espera = window.setTimeout(() => { id = requestAnimationFrame(passo) }, INTERVALO_REPOUSO - 10)
  }

  function desenhar(agora: number) {
    if (!estado || gl.isContextLost()) return
    const parado = semMovimento.matches
    if (pendente === 'nada' && !sujo && (parado || agora - ultimo < INTERVALO - 2)) return

    const dt = Math.max(0, Math.min((agora - ultimo) / 1000, 0.25))
    ultimo = agora
    if (!parado) {
      tempo += dt
      deriva += dt * (0.004 + estado.vento * 0.00045)
    }
    // Rascunho enquanto a luz muda; versão nítida só quando ela para.
    if (pendente === 'rascunho') {
      desenharPaisagem(false)
      pendente = 'final'
    } else if (pendente === 'final' && agora - mudouEm > 160) {
      if (desenharPaisagem(true)) pendente = 'nada'
    }
    gl.viewport(0, 0, tela.width, tela.height)
    pares[naTela].forEach((textura, i) => {
      gl.activeTexture(gl.TEXTURE0 + i)
      gl.bindTexture(gl.TEXTURE_2D, textura)
    })
    uniformes(composicao, tela.width, tela.height, estado)
    gl.uniform1i(composicao.u('uDunas'), 0)
    gl.uniform1i(composicao.u('uMolhado'), 1)
    gl.uniform1i(composicao.u('uAgua'), dados().agua)
    gl.uniform1f(composicao.u('uTempo'), tempo)
    gl.uniform1f(composicao.u('uDeriva'), deriva)
    gl.uniform1f(composicao.u('uNuvens'), estado.nuvens / 100)
    gl.uniform1f(composicao.u('uChuva'), estado.chuva)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    sujo = false
    aoDesenhar()
  }

  function invalidar(comRascunho = true) {
    mudouEm = comRascunho ? performance.now() : 0
    pendente = comRascunho ? 'rascunho' : 'final'
    pintado = estado
    faixa = 0
    sujo = true
    agendar()
  }

  function ajustar() {
    const { clientWidth, clientHeight } = tela
    if (!clientWidth || !clientHeight) return
    const escala = Math.min(devicePixelRatio, LARGURA_MAXIMA / clientWidth)
    const largura = Math.round(clientWidth * escala)
    const altura = Math.round(clientHeight * escala)
    if (tela.width === largura && tela.height === altura) return
    tela.width = largura
    tela.height = altura
    invalidar()
    // Redimensionar apaga o canvas: redesenha já, para não piscar preto.
    desenhar(performance.now())
  }

  const observador = new ResizeObserver(ajustar)
  observador.observe(tela)
  ajustar()
  agendar()

  return {
    atualizar(novo: EstadoDaCena) {
      const primeiro = !estado
      estado = novo
      sujo = true
      if (!pintado || primeiro) {
        invalidar()
        desenhar(performance.now())
        return
      }
      // Com o relógio andando a luz quase não muda: refaz a paisagem só quando dá para notar,
      // e direto na versão nítida, sem passar pelo rascunho.
      const passo = Math.max(
        Math.abs(novo.sol.elevacao - pintado.sol.elevacao),
        Math.abs(novo.sol.anguloHorario - pintado.sol.anguloHorario),
        Math.abs(novo.nuvens - pintado.nuvens) / 5,
        Math.abs(novo.chuva - pintado.chuva) * 100,
      )
      if (novo.bioma !== pintado.bioma || passo > 1) invalidar()
      else if (passo > 0.4) invalidar(false)
      else agendar()
    },
    destruir() {
      clearTimeout(espera)
      cancelAnimationFrame(id)
      observador.disconnect()
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
