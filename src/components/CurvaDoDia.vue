<script setup lang="ts">
import { computed, onBeforeUnmount, ref, shallowRef, watch } from 'vue'
import { caminho, normalizar, suavizar } from '../lib/curva'
import { extremos, type Medida } from '../lib/medidas'

const props = defineProps<{ medida: Medida; hora: number; descricao: string; comExtremos: boolean }>()
const emit = defineEmits<{ escolher: [hora: number]; agora: [] }>()

const FIM = 24 - 1 / 60
const trilho = ref<HTMLElement>()
const arrastando = ref(false)

const destino = computed(() => normalizar(props.medida.serie, props.medida.escala))
const alturas = shallowRef(destino.value)
const area = computed(() => `${linha.value}L1000 116L0 116Z`)
// Perto do ponto, o rótulo repetiria o valor de agora e ficaria embaixo dele.
const rotulos = computed(() =>
  props.comExtremos ? extremos(props.medida).filter((e) => Math.abs(e.hora - props.hora) > 2.6) : [],
)

// Ao trocar de medida, a linha escorre de uma forma para a outra.
let animacao = 0
watch(destino, (para, antes) => {
  if (para.every((v, i) => v === antes[i])) return
  cancelAnimationFrame(animacao)
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    alturas.value = para
    return
  }
  const de = alturas.value
  const inicio = performance.now()
  const passo = (t: number) => {
    const k = 1 - (1 - Math.min(1, Math.max(0, (t - inicio) / 420))) ** 3
    alturas.value = para.map((v, i) => de[i] + (v - de[i]) * k)
    if (k < 1) animacao = requestAnimationFrame(passo)
  }
  animacao = requestAnimationFrame(passo)
})
onBeforeUnmount(() => cancelAnimationFrame(animacao))

const linha = computed(() => caminho(alturas.value, 1000, 100))
const posicao = computed(() => ({
  left: `${(props.hora / 24) * 100}%`,
  top: `${suavizar(alturas.value, props.hora) * 100}%`,
}))

function escolher(hora: number) {
  emit('escolher', Math.max(0, Math.min(FIM, hora)))
}
function apontar(e: PointerEvent) {
  const { left, width } = trilho.value!.getBoundingClientRect()
  // Passos de 5 minutos: fluido no arrasto e legível no relógio.
  escolher(Math.round(((e.clientX - left) / width) * 288) / 12)
}
function pegar(e: PointerEvent) {
  if (e.button) return
  ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
  arrastando.value = true
  apontar(e)
}
function teclar(e: KeyboardEvent) {
  const passos: Record<string, number> = {
    ArrowLeft: -0.25, ArrowDown: -0.25, ArrowRight: 0.25, ArrowUp: 0.25, PageDown: -3, PageUp: 3,
  }
  if (e.key in passos) escolher(props.hora + passos[e.key])
  else if (e.key === 'Home') escolher(0)
  else if (e.key === 'End') escolher(FIM)
  else if (e.key === 'Escape') emit('agora')
  else return
  e.preventDefault()
}
</script>

<template>
  <div
    class="curva"
    role="slider"
    tabindex="0"
    aria-label="Hora do dia"
    aria-valuemin="0"
    aria-valuemax="24"
    :aria-valuenow="Number(hora.toFixed(2))"
    :aria-valuetext="descricao"
    @pointerdown="pegar"
    @pointermove="arrastando && apontar($event)"
    @pointerup="arrastando = false"
    @pointercancel="arrastando = false"
    @dblclick="emit('agora')"
    @keydown="teclar"
  >
    <div ref="trilho" class="trilho">
      <svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="preenchimento" x2="0" y2="1">
            <stop stop-color="#fff" stop-opacity="0.3" />
            <stop offset="1" stop-color="#fff" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <path class="area" :d="area" />
        <path class="linha" :d="linha" vector-effect="non-scaling-stroke" />
      </svg>
      <span
        v-for="r in rotulos"
        :key="r.hora"
        class="extremo"
        :style="{ left: `clamp(1em, ${(r.hora / 24) * 100}%, 100% - 1em)`, top: `${suavizar(alturas, r.hora) * 100}%` }"
        >{{ r.texto }}</span
      >
      <span class="ponto" :class="{ arrastando }" :style="posicao" />
    </div>
    <div class="horas" aria-hidden="true">
      <span v-for="h in 7" :key="h" :class="{ impar: h % 2 }" :style="{ left: `${h * 12.5}%` }">
        {{ String(h * 3).padStart(2, '0') }}h
      </span>
    </div>
  </div>
</template>

<style scoped>
.curva {
  position: relative;
  padding: max(30px, 5.5cqh) var(--margem) 0;
  cursor: pointer;
  touch-action: none;
  outline: none;
}
.trilho {
  position: relative;
  height: 12cqh;
}
svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 0 5px rgb(255 255 255 / 0.55));
}
.area {
  fill: url(#preenchimento);
}
.linha {
  fill: none;
  stroke: #fff;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.extremo {
  position: absolute;
  transform: translate(-50%, calc(-100% - 8px));
  font-size: var(--texto-g);
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
  pointer-events: none;
}
.ponto {
  position: absolute;
  width: 21px;
  height: 21px;
  margin: -10.5px;
  border-radius: 50%;
  background: #fff;
  cursor: grab;
  box-shadow: 0 0 0 5.5px rgb(255 255 255 / 0.32), 0 0 44px 14px rgb(255 255 255 / 0.2);
  transition: box-shadow 0.2s;
}
.curva:hover .ponto,
.ponto.arrastando {
  box-shadow: 0 0 0 8px rgb(255 255 255 / 0.32), 0 0 44px 16px rgb(255 255 255 / 0.24);
}
.ponto.arrastando {
  cursor: grabbing;
}
.curva:focus-visible .ponto {
  box-shadow: 0 0 0 4px rgb(0 0 0 / 0.35), 0 0 0 7px #fff;
}
.horas {
  position: relative;
  height: 1.3em;
  margin: max(14px, 3.2cqh) 0 max(6px, 1.6cqh);
  font-size: var(--texto-p);
  font-weight: 560;
}
.horas span {
  position: absolute;
  transform: translateX(-50%);
}
@container janela (max-width: 520px) {
  .impar {
    display: none;
  }
}
</style>
