import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'

/** Janela do sistema quando roda como app; nula no navegador. */
export const janelaNativa = isTauri() ? getCurrentWindow() : null
