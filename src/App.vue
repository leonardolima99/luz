<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, shallowRef } from 'vue'
import BuscaLugar from './components/BuscaLugar.vue'
import Cena from './components/Cena.vue'
import CurvaDoDia from './components/CurvaDoDia.vue'
import Medidas from './components/Medidas.vue'
import Opcoes from './components/Opcoes.vue'
import { ATINS, buscarPrevisao, chuva, descrever, horaLocal, noMomento, type Lugar, type Previsao } from './lib/clima'
import { janelaNativa } from './lib/janela'
import { medidasDoDia, type IdMedida } from './lib/medidas'
import { opcoesSalvas, salvarOpcoes, type Opcoes as Escolhas } from './lib/opcoes'
import { posicaoDoSol } from './lib/sol'

const CHAVE = 'luz:lugar'

function lugarSalvo(): Lugar {
  try {
    return JSON.parse(localStorage.getItem(CHAVE) ?? 'null') ?? ATINS
  } catch {
    return ATINS
  }
}

const lugar = shallowRef(lugarSalvo())
const previsao = shallowRef<Previsao | null>(null)
const erro = ref(false)
const instante = ref(Date.now())
const horaEscolhida = ref<number | null>(null)
const modo = ref<'normal' | 'cheia' | 'mini' | 'fechada'>('normal')
const ambiente = ref<HTMLCanvasElement | null>(null)
const opcoes = shallowRef(opcoesSalvas())
const opcoesAbertas = ref(false)
const botaoOpcoes = ref<HTMLButtonElement>()

function mudarOpcoes(novas: Escolhas) {
  opcoes.value = novas
  salvarOpcoes(novas)
}
function fecharOpcoes() {
  opcoesAbertas.value = false
  botaoOpcoes.value?.focus({ preventScroll: true })
}

// Antes de a previsão chegar, usa o fuso do próprio aparelho.
const fuso = computed(() => previsao.value?.fuso ?? -new Date().getTimezoneOffset() * 60)
const horaAgora = computed(() => horaLocal(instante.value, fuso.value))
const hora = computed(() => horaEscolhida.value ?? horaAgora.value)
const relogio = computed(() => {
  const minutos = Math.floor(hora.value * 60 + 1e-6)
  return `${String(Math.floor(minutos / 60)).padStart(2, '0')}:${String(minutos % 60).padStart(2, '0')}`
})

const momento = computed(() => previsao.value && noMomento(previsao.value, hora.value))
const medidas = computed(() =>
  previsao.value && momento.value ? medidasDoDia(previsao.value, momento.value, opcoes.value.informacoes) : [],
)
const medidaEscolhida = ref<IdMedida>('temperatura')
// A escolhida pode ter sido desligada nas opções: volta para a temperatura.
const medida = computed(() => medidas.value.find((m) => m.id === medidaEscolhida.value) ?? medidas.value[0])
const sol = computed(() =>
  posicaoDoSol(instante.value + (hora.value - horaAgora.value) * 3_600_000, lugar.value.lat, lugar.value.lon),
)
const descricao = computed(() =>
  momento.value ? descrever(momento.value.codigo, momento.value.nuvens, sol.value) : '',
)
const estadoDaCena = computed(() => {
  const agua = chuva(momento.value?.codigo ?? 0)
  const nuvens = momento.value?.nuvens ?? 30
  return {
    bioma: opcoes.value.bioma,
    sol: sol.value,
    // A previsão às vezes traz chuva com pouca nuvem; na cena, chuva pede céu fechado.
    nuvens: agua ? Math.max(nuvens, 85) : nuvens,
    chuva: agua,
    vento: momento.value?.vento ?? 10,
  }
})

let pedido: AbortController | undefined
async function carregar() {
  pedido?.abort()
  const atual = (pedido = new AbortController())
  erro.value = false
  try {
    const nova = await buscarPrevisao(lugar.value, atual.signal)
    if (!atual.signal.aborted) previsao.value = nova
  } catch {
    if (!atual.signal.aborted) erro.value = true
  }
}

function trocarLugar(novo: Lugar) {
  lugar.value = novo
  previsao.value = null
  horaEscolhida.value = null
  localStorage.setItem(CHAVE, JSON.stringify(novo))
  carregar()
}

let animacao = 0
function escolherHora(h: number) {
  cancelAnimationFrame(animacao)
  horaEscolhida.value = h
}
function voltarParaAgora() {
  cancelAnimationFrame(animacao)
  const de = horaEscolhida.value
  if (de === null) return
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    horaEscolhida.value = null
    return
  }
  const inicio = performance.now()
  const passo = (t: number) => {
    const k = Math.min(1, Math.max(0, (t - inicio) / 900))
    const suave = 1 - (1 - k) ** 3
    horaEscolhida.value = k < 1 ? de + (horaAgora.value - de) * suave : null
    if (k < 1) animacao = requestAnimationFrame(passo)
  }
  animacao = requestAnimationFrame(passo)
}

// No app, os botões agem na janela do sistema; no navegador, na janela desenhada.
function minimizar() {
  if (janelaNativa) janelaNativa.minimize()
  else modo.value = modo.value === 'mini' ? 'normal' : 'mini'
  opcoesAbertas.value = false
}
function maximizar() {
  if (janelaNativa) janelaNativa.toggleMaximize()
  else modo.value = modo.value === 'cheia' ? 'normal' : 'cheia'
}
function fechar() {
  if (janelaNativa) janelaNativa.close()
  else modo.value = 'fechada'
}
async function acompanharTamanho() {
  modo.value = (await janelaNativa!.isMaximized()) ? 'cheia' : 'normal'
}
let pararDeAcompanhar: (() => void) | undefined

let minutos = 0
let ultimaCarga = Date.now()
function acertarRelogio() {
  if (document.hidden) return
  instante.value = Date.now()
  if (instante.value - ultimaCarga > 15 * 60_000) {
    ultimaCarga = instante.value
    carregar()
  }
}

onMounted(async () => {
  carregar()
  minutos = window.setInterval(acertarRelogio, 20_000)
  document.addEventListener('visibilitychange', acertarRelogio)
  pararDeAcompanhar = await janelaNativa?.onResized(acompanharTamanho)
})
onBeforeUnmount(() => {
  clearInterval(minutos)
  cancelAnimationFrame(animacao)
  document.removeEventListener('visibilitychange', acertarRelogio)
  pedido?.abort()
  pararDeAcompanhar?.()
})
</script>

<template>
  <canvas v-if="!janelaNativa" ref="ambiente" class="ambiente" width="64" height="40" aria-hidden="true" />

  <button v-if="modo === 'fechada'" class="reabrir" @click="modo = 'normal'">Abrir luz</button>

  <main v-else class="janela" :class="[modo, { nativa: janelaNativa }]">
    <Cena :estado="estadoDaCena" :ambiente="ambiente" />
    <div class="veu" />

    <header data-tauri-drag-region>
      <h1 data-tauri-drag-region>luz</h1>
      <nav aria-label="Janela">
        <button
          v-if="modo !== 'mini'"
          ref="botaoOpcoes"
          class="abrir-opcoes"
          aria-label="Opções"
          title="Opções"
          :aria-expanded="opcoesAbertas"
          @click="opcoesAbertas = !opcoesAbertas"
        >
          <svg viewBox="0 0 16 16"><path d="M3 5.5h5.2m3.6 0H13M3 10.5h1.2m3.6 0H13" /><circle cx="10" cy="5.5" r="1.7" /><circle cx="6" cy="10.5" r="1.7" /></svg>
        </button>
        <button
          :aria-label="modo === 'mini' ? 'Restaurar' : 'Minimizar'"
          @click="minimizar"
        >
          <svg viewBox="0 0 16 16"><path :d="modo === 'mini' ? 'M4 10l4-4 4 4' : 'M4 8h8'" /></svg>
        </button>
        <button
          class="maximizar"
          :aria-label="modo === 'cheia' ? 'Restaurar tamanho' : 'Maximizar'"
          @click="maximizar"
        >
          <svg viewBox="0 0 16 16">
            <path :d="modo === 'cheia' ? 'M4.5 6.5h5v5h-5zM6.5 6.5v-2h5v5h-2' : 'M4.5 4.5h7v7h-7z'" />
          </svg>
        </button>
        <button aria-label="Fechar" @click="fechar">
          <svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7m0-7l-7 7" /></svg>
        </button>
      </nav>
    </header>

    <!-- O painel de opções cobre este canto. -->
    <section v-show="!opcoesAbertas" class="agora">
      <BuscaLugar :lugar="lugar" @escolher="trocarLugar" />
      <p class="temperatura">{{ momento ? Math.round(momento.temperatura) : '–' }}°</p>
    </section>

    <section class="detalhes">
      <p class="relogio">{{ relogio }}</p>
      <template v-if="momento">
        <p class="descricao">{{ descricao }}</p>
        <p v-if="previsao?.sol && opcoes.informacoes.includes('sol') && modo !== 'mini'" class="sol">
          Sol das {{ previsao.sol.nasce }} às {{ previsao.sol.poe }}
        </p>
      </template>
      <template v-else-if="erro">
        <p class="descricao" role="alert">Sem previsão agora</p>
        <button class="acao" @click="carregar">Tentar de novo</button>
      </template>
      <button v-if="horaEscolhida !== null" class="acao" @click="voltarParaAgora">Voltar para agora</button>
    </section>

    <section v-if="medida && modo !== 'mini'" class="rodape">
      <CurvaDoDia
        :medida="medida"
        :hora="hora"
        :descricao="`${relogio}, ${medida.nome} ${medida.valor} ${medida.complemento ?? ''}, ${descricao}`"
        :com-extremos="opcoes.informacoes.includes('extremos')"
        @escolher="escolherHora"
        @agora="voltarParaAgora"
      />
      <Medidas :medidas="medidas" :escolhida="medida.id" @escolher="medidaEscolhida = $event" />
    </section>

    <Opcoes v-if="opcoesAbertas" :opcoes="opcoes" @mudar="mudarOpcoes" @fechar="fecharOpcoes" />
  </main>
</template>

<style scoped>
.ambiente {
  position: fixed;
  inset: -12vmax;
  width: calc(100% + 24vmax);
  height: calc(100% + 24vmax);
  filter: blur(48px) brightness(0.62) saturate(1.1);
}
.janela {
  --margem: 3.2cqw;
  --texto-p: clamp(12px, 1.12cqw, 20px);
  --texto-g: clamp(15px, 1.5cqw, 27px);
  container: janela / size;
  position: relative;
  /* 16:10, como na referência, com respiro em volta. */
  width: min(89vw, calc(87dvh * 1.6), 1500px);
  aspect-ratio: 1.6;
  overflow: hidden;
  border-radius: 16px;
  box-shadow: 0 30px 80px rgb(0 0 0 / 0.42), 0 4px 16px rgb(0 0 0 / 0.2);
  text-shadow: 0 0 18px rgb(40 20 50 / 0.28);
}
.janela::after {
  content: '';
  position: absolute;
  inset: 0;
  border-radius: inherit;
  box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.2);
  pointer-events: none;
}
.cheia {
  width: 100vw;
  height: 100dvh;
  aspect-ratio: auto;
  border-radius: 0;
}
.cheia::after {
  display: none;
}
/* No app, a janela do sistema é a própria cena, com a sombra do macOS. */
.nativa {
  width: 100vw;
  height: 100dvh;
  aspect-ratio: auto;
  box-shadow: none;
}
.mini {
  width: 330px;
  aspect-ratio: 2;
}
.veu {
  position: absolute;
  inset: 0;
  background:
    linear-gradient(rgb(35 18 52 / 0.16), transparent 40%),
    linear-gradient(transparent 56%, rgb(40 20 48 / 0.62));
  pointer-events: none;
}

header {
  position: absolute;
  z-index: 2;
  inset: 0 0 auto;
  display: flex;
  align-items: center;
  justify-content: space-between;
  height: max(40px, 7.2cqh);
  padding: 0 max(4px, 0.9cqw) 0 max(20px, 3.2cqw);
}
h1 {
  margin: 0;
  font-size: var(--texto-g);
  font-weight: 680;
  font-stretch: 118%;
}
nav {
  display: flex;
}
nav button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: inherit;
  cursor: pointer;
}
nav button:hover {
  background: rgb(255 255 255 / 0.16);
}
nav svg {
  width: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.1;
}

.agora {
  position: absolute;
  z-index: 1;
  top: 10.2cqh;
  left: var(--margem);
}
p {
  margin: 0;
}
.temperatura {
  margin: 0.045em 0 0 -0.045em;
  font-size: 20cqw;
  font-weight: 230;
  font-stretch: 112%;
  line-height: 0.8;
  letter-spacing: -0.055em;
  pointer-events: none;
  user-select: none;
}
.detalhes {
  position: absolute;
  z-index: 1;
  top: 9.4cqh;
  right: var(--margem);
  text-align: right;
}
/* Sombra difusa atrás do texto miúdo, que sumiria no sol e no brilho da água. */
.detalhes::before {
  content: '';
  position: absolute;
  z-index: -1;
  inset: -8% -40% -14% -16%;
  background: radial-gradient(closest-side, rgb(74 34 40 / 0.46), rgb(74 34 40 / 0.36) 50%, transparent);
  pointer-events: none;
}
.relogio {
  margin-bottom: 0.26em;
  font-size: clamp(27px, 3.55cqw, 62px);
  font-weight: 330;
  font-stretch: 116%;
  line-height: 1.05;
  letter-spacing: -0.045em;
  font-variant-numeric: tabular-nums;
}
.descricao {
  font-size: var(--texto-g);
  font-weight: 580;
  line-height: 1.25;
}
.sol {
  font-size: var(--texto-p);
  font-weight: 480;
  line-height: 1.45;
}
.rodape {
  position: absolute;
  inset: auto 0 0;
}
.abrir-opcoes {
  margin-right: 10px;
}
.acao,
.reabrir {
  padding: 0.45em 0.9em;
  border: 0;
  border-radius: 99px;
  background: rgb(24 18 40 / 0.45);
  color: #fff;
  font: inherit;
  font-size: max(12px, var(--texto-p, 14px));
  font-weight: 540;
  cursor: pointer;
}
.acao {
  margin-top: 0.8em;
}
.acao:hover,
.reabrir:hover {
  background: rgb(24 18 40 / 0.7);
}
.reabrir {
  position: relative;
  font-size: 16px;
}

.mini .agora {
  top: 48px;
  left: 20px;
}
.mini .temperatura {
  margin-top: 0.14em;
  font-size: 84px;
}
.mini .detalhes {
  top: auto;
  right: 20px;
  bottom: 16px;
}
.mini .maximizar {
  display: none;
}

@container janela (max-width: 520px) {
  .temperatura {
    font-size: 40cqw;
  }
}
/* No celular não há mesa em volta: a cena ocupa a tela. */
@media (max-width: 640px) {
  .janela:not(.mini) {
    --margem: 24px;
    width: 100vw;
    height: 100dvh;
    aspect-ratio: auto;
    border-radius: 0;
  }
  .janela:not(.mini)::after,
  .maximizar {
    display: none;
  }
  .janela:not(.mini) .detalhes {
    top: calc(10.2cqh + 58cqw);
    right: auto;
    left: var(--margem);
    text-align: left;
  }
}
</style>
