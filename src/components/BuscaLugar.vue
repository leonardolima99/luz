<script setup lang="ts">
import { nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { buscarLugares, type Lugar } from '../lib/clima'
import { janelaNativa } from '../lib/janela'

const props = defineProps<{ lugar: Lugar }>()
const emit = defineEmits<{ escolher: [lugar: Lugar] }>()

const aberta = ref(false)
const texto = ref('')
const resultados = ref<Lugar[]>([])
const aviso = ref('')
const ativo = ref(0)
const raiz = ref<HTMLElement>()
const campo = ref<HTMLInputElement>()
const botao = ref<HTMLButtonElement>()
let espera = 0
let pedido: AbortController | undefined

async function abrir() {
  aberta.value = true
  texto.value = ''
  resultados.value = []
  aviso.value = ''
  await nextTick()
  campo.value?.focus()
}
async function fechar(devolverFoco = true) {
  aberta.value = false
  await nextTick()
  if (devolverFoco) botao.value?.focus()
}
function escolher(lugar?: Lugar) {
  if (!lugar) return
  emit('escolher', lugar)
  fechar()
}
function mover(passo: number) {
  const n = resultados.value.length
  if (n) ativo.value = (ativo.value + passo + n) % n
}

watch(texto, (valor) => {
  clearTimeout(espera)
  pedido?.abort()
  resultados.value = []
  aviso.value = ''
  const termo = valor.trim()
  if (termo.length < 2) return
  espera = window.setTimeout(async () => {
    const atual = (pedido = new AbortController())
    try {
      const lugares = await buscarLugares(termo, atual.signal)
      if (atual.signal.aborted) return
      resultados.value = lugares
      ativo.value = 0
      if (!lugares.length) aviso.value = 'Nenhum lugar com esse nome'
    } catch {
      if (!atual.signal.aborted) aviso.value = 'A busca falhou. Confira a conexão.'
    }
  }, 250)
})

function localizar() {
  aviso.value = 'Procurando você…'
  navigator.geolocation.getCurrentPosition(
    ({ coords }) =>
      escolher({ nome: 'Minha localização', regiao: '', lat: coords.latitude, lon: coords.longitude }),
    () => (aviso.value = 'O navegador não liberou a localização'),
    { timeout: 10_000 },
  )
}

function foraDaqui(e: PointerEvent) {
  if (aberta.value && !raiz.value?.contains(e.target as Node)) fechar(false)
}
document.addEventListener('pointerdown', foraDaqui)
onBeforeUnmount(() => {
  document.removeEventListener('pointerdown', foraDaqui)
  clearTimeout(espera)
  pedido?.abort()
})
</script>

<template>
  <div ref="raiz" class="lugar">
    <button v-if="!aberta" ref="botao" class="nome" title="Trocar de lugar" @click="abrir">
      {{ props.lugar.nome }}<template v-if="props.lugar.regiao">, {{ props.lugar.regiao }}</template>
    </button>
    <template v-else>
      <input
        ref="campo"
        v-model="texto"
        class="nome"
        placeholder="Buscar cidade"
        aria-label="Buscar cidade"
        role="combobox"
        aria-controls="lugares"
        :aria-expanded="resultados.length > 0"
        :aria-activedescendant="resultados.length ? `lugar-${ativo}` : undefined"
        autocomplete="off"
        spellcheck="false"
        @keydown.esc="fechar()"
        @keydown.enter.prevent="escolher(resultados[ativo])"
        @keydown.down.prevent="mover(1)"
        @keydown.up.prevent="mover(-1)"
      />
      <div v-if="resultados.length || aviso || !janelaNativa" class="painel">
        <ul v-if="resultados.length" id="lugares" role="listbox">
          <li
            v-for="(r, i) in resultados"
            :id="`lugar-${i}`"
            :key="`${r.lat},${r.lon}`"
            role="option"
            :aria-selected="i === ativo"
            @pointermove="ativo = i"
            @click="escolher(r)"
          >
            {{ r.nome }} <small>{{ r.regiao }}</small>
          </li>
        </ul>
        <p v-if="aviso" role="status">{{ aviso }}</p>
        <!-- O webview do macOS não oferece localização ao app. -->
        <button v-if="!janelaNativa" @click="localizar">Usar minha localização</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.lugar {
  position: relative;
  z-index: 3;
}
.nome {
  display: block;
  max-width: 60cqw;
  padding: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  font-size: var(--texto-g);
  font-weight: 580;
  line-height: 1.5;
  text-align: left;
}
button.nome {
  cursor: pointer;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
button.nome:hover {
  text-decoration: underline;
  text-decoration-thickness: 1px;
  text-underline-offset: 0.3em;
}
input.nome {
  width: 250px;
  outline: none;
  box-shadow: 0 1px #fff;
}
input::placeholder {
  color: rgb(255 255 255 / 0.75);
}
.painel {
  position: absolute;
  top: calc(100% + 10px);
  left: -12px;
  width: 290px;
  padding: 6px;
  border-radius: 12px;
  background: rgb(38 22 48 / 0.78);
  backdrop-filter: blur(24px);
  font-size: 14px;
}
ul {
  margin: 0;
  padding: 0;
  list-style: none;
}
li,
.painel button {
  display: block;
  width: 100%;
  padding: 8px 10px;
  border: 0;
  border-radius: 7px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
li[aria-selected='true'],
.painel button:hover {
  background: rgb(255 255 255 / 0.14);
}
small {
  margin-left: 4px;
  font-size: 13px;
  opacity: 0.75;
}
p {
  margin: 0;
  padding: 8px 10px;
}
</style>
