<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { BIOMAS } from '../lib/biomas'
import { INFORMACOES, type Informacao, type Opcoes } from '../lib/opcoes'

const props = defineProps<{ opcoes: Opcoes }>()
const emit = defineEmits<{ mudar: [opcoes: Opcoes]; fechar: [] }>()

const painel = ref<HTMLElement>()
onMounted(() => painel.value?.focus())

function alternar(id: Informacao, marcada: boolean) {
  const informacoes = INFORMACOES.map((i) => i.id).filter((i) =>
    i === id ? marcada : props.opcoes.informacoes.includes(i),
  )
  emit('mudar', { ...props.opcoes, informacoes })
}
</script>

<template>
  <aside ref="painel" class="opcoes" role="dialog" aria-label="Opções" tabindex="-1" @keydown.esc="emit('fechar')">
    <div class="topo">
      <h2>Opções</h2>
      <button aria-label="Fechar opções" @click="emit('fechar')">
        <svg viewBox="0 0 16 16"><path d="M4.5 4.5l7 7m0-7l-7 7" /></svg>
      </button>
    </div>

    <fieldset class="biomas">
      <legend>Paisagem</legend>
      <label v-for="b in BIOMAS" :key="b.id">
        <input
          type="radio"
          name="bioma"
          :value="b.id"
          :checked="b.id === opcoes.bioma"
          @change="emit('mudar', { ...opcoes, bioma: b.id })"
        />
        <img :src="`/biomas/${b.id}.jpg`" alt="" width="264" height="165" draggable="false" />
        <span>{{ b.nome }}</span>
      </label>
    </fieldset>

    <fieldset class="informacoes">
      <legend>Informações na tela</legend>
      <label v-for="i in INFORMACOES" :key="i.id">
        {{ i.nome }}
        <input
          type="checkbox"
          :checked="opcoes.informacoes.includes(i.id)"
          @change="alternar(i.id, ($event.target as HTMLInputElement).checked)"
        />
      </label>
    </fieldset>
  </aside>
</template>

<style scoped>
.opcoes {
  position: absolute;
  z-index: 4;
  inset: 0 auto 0 0;
  width: min(332px, 100%);
  padding: 14px 20px 20px;
  overflow-y: auto;
  background: rgb(30 20 42 / 0.8);
  backdrop-filter: blur(28px);
  font-size: 14px;
  text-shadow: none;
  outline: none;
  scrollbar-width: thin;
  scrollbar-color: rgb(255 255 255 / 0.3) transparent;
}
.topo {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}
h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 640;
}
.topo button {
  display: grid;
  place-items: center;
  width: 32px;
  height: 32px;
  margin-right: -8px;
  padding: 0;
  border: 0;
  border-radius: 8px;
  background: none;
  color: inherit;
  cursor: pointer;
}
.topo button:hover {
  background: rgb(255 255 255 / 0.16);
}
svg {
  width: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 1.1;
}
fieldset {
  min-width: 0;
  margin: 0 0 22px;
  padding: 0;
  border: 0;
}
legend {
  margin-bottom: 10px;
  padding: 0;
  font-weight: 560;
}
.biomas {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 12px;
}
.biomas legend {
  margin-bottom: 10px;
}
.biomas label {
  position: relative;
  cursor: pointer;
}
.biomas input {
  position: absolute;
  opacity: 0;
}
.biomas img {
  display: block;
  width: 100%;
  height: auto;
  border-radius: 9px;
}
.biomas label:hover img {
  filter: brightness(1.12);
}
.biomas input:checked + img {
  box-shadow: 0 0 0 2px rgb(30 20 42), 0 0 0 4px #fff;
}
.biomas input:focus-visible + img {
  outline: 2px solid #fff;
  outline-offset: 5px;
}
.biomas span {
  display: block;
  margin-top: 6px;
}
.biomas input:checked ~ span {
  font-weight: 640;
}
.informacoes {
  margin-bottom: 0;
}
.informacoes label {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: 34px;
  cursor: pointer;
}
/* Interruptor feito do próprio checkbox. */
.informacoes input {
  position: relative;
  appearance: none;
  width: 36px;
  height: 21px;
  margin: 0;
  border-radius: 99px;
  background: rgb(255 255 255 / 0.24);
  cursor: pointer;
  transition: background 0.15s;
}
.informacoes input::before {
  content: '';
  position: absolute;
  inset: 3px auto 3px 3px;
  width: 15px;
  border-radius: 50%;
  background: #fff;
  transition: transform 0.15s;
}
.informacoes input:checked {
  background: #d98a4e;
}
.informacoes input:checked::before {
  transform: translateX(15px);
}
.informacoes input:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 2px;
}
</style>
