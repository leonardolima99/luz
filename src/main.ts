import '@fontsource-variable/archivo/wdth.css'
import { createApp } from 'vue'
import App from './App.vue'
import './estilo.css'
import { janelaNativa } from './lib/janela'

if (janelaNativa) document.documentElement.classList.add('nativo')

createApp(App).mount('#app')
