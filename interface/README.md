# Interface de pilotagem — Balloone G5

Cockpit web de pilotagem FPV desenvolvido em conformidade com o Manual de Identidade Visual (MIV) da Titans e com a Seção 9 do Edital PS 2026/2. Usa TypeScript, Vite e recursos 100% locais (incluindo fontes WOFF2 auto-hospedadas em `public/fonts/`), sem depender de internet durante a operação. Requer **Node.js 22.12.0** ou mais recente.

## Rodar no notebook ou tablet

Na raiz do repositório, com internet, instale as dependências e inicie o servidor:

```sh
npm ci
npm run dev
```

Com o servidor rodando, conecte o dispositivo ao Wi-Fi `BALLOONE_G5` (senha `123456789`) e abra [http://127.0.0.1:5173](http://127.0.0.1:5173). Em **Conexão**, mantenha o IP `192.168.4.1`, informe o token do firmware (`balloone` por padrão) e clique em **Conectar**.

O layout adapta-se automaticamente para **notebook** (teclado e mouse em tela cheia sem rolagem) e **tablet** (paisagem com empunhadura bimanual ou retrato com vídeo no topo e controles divididos abaixo).

## Recursos de pilotagem e competição

- **Protocolo e segurança:** envia `token,sequência,comando` por WebSocket na porta 81 a cada 100 ms, supervisionando o limite provisório de 350 ms do watchdog do firmware. O movimento só é liberado após o `ACK` do `STOP` inicial.
- **Controles:** segure os botões táteis ou use **WASD / setas**. Soltar o controle, pressionar **PARAR**, **Espaço** ou **Esc**, abrir **Conexão/Diagnóstico** ou trocar de aba envia `STOP`. Em caso de queda, a reconexão continua manual (com botão rápido **Reconectar** na barra de alerta).
- **Câmera frontal (ESP32-CAM):** exibe o fluxo MJPEG de `http://192.168.4.1/stream` (porta 80) com leitura da resolução real, **Mira frontal** vetorial opcional para alinhamento do mecanismo de 25 cm, botão **Recarregar** independente do WebSocket e modo **Tela cheia**.
- **Identidade Titans e legibilidade externa:** usa exclusivamente a paleta oficial do MIV e o elmo em proporção oficial (altura em múltiplos de 5, respiro ≥ 11%, sem sombra ou transparência), com alternância em 1 toque entre **tema escuro** e **tema claro** (alto contraste para operação às 10h sob sol direto).
- **Apoio ao round (Edital §5):** cronômetro regressivo de **15:00** com seleção de round (`R1`, `R2`, `R3`) e painel **Placar** com os valores do edital (+1 balão azul, +2 balão vermelho, +4 Balloone adversário).
- **Diagnóstico e CSV:** em **Diagnóstico**, acompanhe RTT atual, mediana, p95, máximo, histórico gráfico contra o teto de 350 ms, log de eventos da sessão e exportação em **Exportar CSV** (`balloone-rtt.csv`, últimos 200 ACK, sem credenciais). Os motores continuam simulados na serial; para ensaios na placa, siga o [plano de validação de rede](../docs/rede/testes.md).

## Compilar e testar

Na raiz do repositório:

```sh
npm run build
npx playwright install chromium
npm test
```

`npm run build` gera os arquivos estáticos em `interface/dist/`. A suíte em `interface/tests/pilotagem.spec.ts` executa **10 testes automatizados** com WebSocket e stream simulados cobrindo autenticação, liberação após `ACK`, timeout de 350 ms, `Escape`, CSV, tema escuro/claro, mira, placar, conformidade do elmo MIV e responsividade em notebook e tablet.

## Proposta para a competição

Pilotar pelo celular com a interface hospedada diretamente na ESP32-CAM é uma **proposta** pendente de decisão do grupo no Notion. Hoje, a interface roda localmente no navegador (notebook ou tablet) e a placa serve o controle WebSocket e o vídeo MJPEG.
