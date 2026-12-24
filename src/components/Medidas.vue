<script setup lang="ts">
import type { IdMedida, Medida } from '../lib/medidas'

defineProps<{ medidas: Medida[]; escolhida: IdMedida }>()
const emit = defineEmits<{ escolher: [id: IdMedida] }>()
</script>

<template>
  <div class="medidas" role="group" aria-label="Medida mostrada na curva">
    <button v-for="m in medidas" :key="m.id" :aria-pressed="m.id === escolhida" @click="emit('escolher', m.id)">
      <span class="valor">{{ m.valor }}<small v-if="m.complemento">{{ m.complemento }}</small></span>
      <span class="nome">{{ m.nome }}</span>
    </button>
  </div>
</template>

<style scoped>
.medidas {
  --recuo: max(8px, 1.1cqw);
  display: flex;
  gap: 4px;
  /* O texto da primeira medida fica alinhado ao começo da curva. */
  padding: 0 calc(var(--margem) - var(--recuo)) max(8px, 2.4cqh);
}
button {
  flex: 1 1 0;
  min-width: 0;
  padding: max(4px, 0.9cqh) var(--recuo);
  border: 0;
  border-radius: 12px;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  text-shadow: inherit;
  white-space: nowrap;
  cursor: pointer;
  transition: background 0.15s;
}
button:hover {
  background: rgb(255 255 255 / 0.1);
}
button[aria-pressed='true'] {
  background: rgb(255 255 255 / 0.22);
}
button:focus-visible {
  outline-offset: -2px;
}
span {
  display: block;
}
.valor {
  font-size: clamp(18px, 2.2cqw, 38px);
  font-weight: 340;
  line-height: 1.2;
  letter-spacing: -0.03em;
  font-variant-numeric: tabular-nums;
}
[aria-pressed='true'] .valor {
  font-weight: 480;
}
small {
  margin-left: 0.4em;
  font-size: max(11px, 0.56em);
  font-weight: 480;
  letter-spacing: 0;
}
.nome {
  font-size: var(--texto-p);
  font-weight: 560;
  line-height: 1.35;
}
@container janela (max-width: 520px) {
  .medidas {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
