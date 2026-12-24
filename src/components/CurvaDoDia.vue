<script setup lang="ts">
import { computed, ref } from 'vue'
import { caminho, normalizar, suavizar } from '../lib/curva'

const props = defineProps<{ temperaturas: number[]; hora: number; descricao: string }>()
const emit = defineEmits<{ escolher: [hora: number]; agora: [] }>()

const FIM = 24 - 1 / 60
const trilho = ref<HTMLElement>()
const arrastando = ref(false)

const alturas = computed(() => normalizar(props.temperaturas))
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
        <path :d="linha" vector-effect="non-scaling-stroke" />
      </svg>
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
  position: absolute;
  inset: auto 0 0;
  padding: 5cqh var(--margem) 0;
  height: 29cqh;
  cursor: pointer;
  touch-action: none;
  outline: none;
}
.trilho {
  position: relative;
  height: 10.8cqh;
}
svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  overflow: visible;
  filter: drop-shadow(0 0 5px rgb(255 255 255 / 0.55));
}
path {
  fill: none;
  stroke: #fff;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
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
  position: absolute;
  inset: auto var(--margem) 4cqh;
  height: 1.3em;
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
