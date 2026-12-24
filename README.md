# luz

Clima do dia sobre paisagens geradas em tempo real: deserto, montanhas, floresta, lago, praia e campos. Vue 3, TypeScript e Vite; dados do [Open-Meteo](https://open-meteo.com), sem chave de API.

```bash
npm install
npm run dev     # http://localhost:5178
npm test
npm run build   # versão web em dist/
npm run app     # app nativo em src-tauri/target/release/bundle/macos/luz.app
npm run app:dev # app nativo com recarga ao salvar
```

O app nativo usa [Tauri](https://tauri.app) e precisa de Rust e das ferramentas do Xcode.

- Arraste a curva (ou use as setas) para percorrer o dia. Dois cliques ou Esc voltam para agora.
- Clique no nome da cidade para trocar de lugar.
- O botão de controles, ao lado de minimizar, abre as opções: paisagem e informações na tela.

## Como a cena funciona

O desenho tem dois passos. A paisagem é cara: sai em baixa resolução durante o arrasto e nítida ao soltar, em faixas para não travar a tela, e só é refeita quando a luz muda o bastante para notar. Céu, nuvens, chuva e movimento da água são baratos: 10 quadros por segundo em repouso, 30 com chuva.

- `src/lib/shaders.ts`: deserto, céu e água em movimento.
- `src/lib/biomas.ts`: as outras paisagens. Cada uma define relevo e cor; a marcha dos raios é comum. A floresta é a exceção: vista de dentro, é feita de planos em profundidade. As miniaturas ficam em `public/biomas/`.
- `src/lib/paleta.ts`: as cores, uma linha por altura do sol.
- `src/lib/opcoes.ts`: opções salvas e informações da tela.
