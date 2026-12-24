# luz

App de clima em que o fundo é uma paisagem desenhada na hora, com a luz do lugar que você escolheu. Se lá são 17:15 e o sol está baixo, a cena também está assim.

![O app às 17:15, com a paisagem do lago e a curva de temperatura do dia](docs/imagens/lago-fim-de-tarde.jpg)

Nenhuma paisagem é foto ou vídeo. O relevo, as árvores, a água e o céu são calculados em WebGL2, e as sombras seguem a posição do sol e da lua. Chuva, nuvens e vento vêm da previsão.

## O que dá para fazer

- Arrastar a curva para ver qualquer hora do dia. As setas do teclado também funcionam. Dois cliques ou Esc voltam para agora.
- Clicar numa medida para vê-la na curva: temperatura, sensação, chuva, umidade, UV ou vento.
- Clicar no nome da cidade para trocar de lugar.
- Escolher a paisagem nas opções: deserto, montanhas, floresta, lago, praia ou campos. Ali também se escolhe quais informações aparecem.

## Rodando

Precisa de Node.

```bash
npm install
npm run dev
```

O app abre em http://localhost:5178.

| Comando | O que faz |
|---|---|
| `npm test` | roda os testes |
| `npm run build` | gera a versão web em `dist/` |
| `npm run app` | gera o app de Mac em `src-tauri/target/release/bundle/macos/luz.app` |
| `npm run app:dev` | abre o app de Mac e recarrega ao salvar |

O app de Mac usa [Tauri](https://tauri.app) e precisa também de Rust e das ferramentas de linha de comando do Xcode. Só foi testado em Apple Silicon.

## Como funciona

O desenho é dividido em dois passos para não gastar processador à toa.

1. **Paisagem.** É a parte cara e só é refeita quando a luz muda o bastante para notar. Durante o arrasto sai em baixa resolução. Ao soltar, a versão nítida é desenhada em 24 faixas, uma por quadro, para a tela não travar.
2. **Céu, nuvens, chuva e água.** São baratos e rodam o tempo todo, a 10 quadros por segundo, ou 30 quando chove.

Num M1 Pro, com a janela aberta e sem chuva, o app usa entre 6% e 7% de um núcleo e uns 180 MB de memória.

| Arquivo | Conteúdo |
|---|---|
| `src/lib/cena.ts` | controla quando e como cada passo é desenhado |
| `src/lib/shaders.ts` | deserto, céu e movimento da água |
| `src/lib/biomas.ts` | as outras cinco paisagens |
| `src/lib/paleta.ts` | as cores para cada altura do sol |
| `src/lib/medidas.ts` | as medidas e a escala de cada uma na curva |
| `src/lib/clima.ts` | busca e leitura da previsão |

As miniaturas das opções ficam em `public/biomas/` e o arquivo de design em `docs/design/`.

## Dados

A previsão e a busca de cidades são do [Open-Meteo](https://open-meteo.com). Não precisa de chave.

## Licença

[MIT](LICENSE).
