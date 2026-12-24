<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { criarCena, type EstadoDaCena } from '../lib/cena'

const props = defineProps<{ estado: EstadoDaCena; ambiente: HTMLCanvasElement | null }>()

const tela = ref<HTMLCanvasElement>()
const semWebgl = ref(false)
let cena: ReturnType<typeof criarCena> = null
let quadros = 0

/** Copia a cena em miniatura para o fundo desfocado atrás da janela. */
function copiarParaAmbiente() {
  // As nuvens andam devagar: um a cada quatro quadros basta.
  if (quadros++ % 4 || !props.ambiente || !tela.value) return
  props.ambiente.getContext('2d')?.drawImage(tela.value, 0, 0, props.ambiente.width, props.ambiente.height)
}

function montar() {
  try {
    cena = criarCena(tela.value!, copiarParaAmbiente)
  } catch (erro) {
    console.error(erro)
  }
  semWebgl.value = !cena
  cena?.atualizar(props.estado)
}

onMounted(montar)
watch(() => props.estado, (novo) => cena?.atualizar(novo))
onBeforeUnmount(() => cena?.destruir())
</script>

<template>
  <canvas ref="tela" class="cena" :class="{ reserva: semWebgl }" aria-hidden="true" />
</template>

<style scoped>
.cena {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}
.reserva {
  background: linear-gradient(#40265c, #b0708a 32%, #e8b661 42%, #a35a5a 48%, #432741);
}
</style>
