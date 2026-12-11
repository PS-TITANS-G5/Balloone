# Interface de pilotagem — Balloone G5

Cockpit web de pilotagem FPV desenvolvido em conformidade com o Manual de Identidade Visual (MIV) da Titans e com a Seção 9 do Edital PS 2026/2. Usa TypeScript, Vite e recursos 100% locais (incluindo fontes WOFF2 auto-hospedadas em `public/fonts/`), sem depender de internet durante a operação.

## Usar

O próprio robô entrega a interface: não precisa instalar nada. Veja [Usar o robô](../README.md#usar-o-robô). A interface simples, de reserva, abre em `http://192.168.4.1/simples`; o código dela fica em `public/simples/`.

O layout adapta-se automaticamente para **notebook** (teclado e mouse em tela cheia sem rolagem) e **tablet** (paisagem com empunhadura bimanual ou retrato com vídeo no topo e controles divididos abaixo).

## Recursos de pilotagem e competição

- **Protocolo e segurança:** envia `token,sequência,comando` por WebSocket na porta 81 a cada 100 ms. Sem comando por 0,5 s, o firmware para os motores; sem confirmação por 5 s, a conexão cai. O movimento só é liberado após o `ACK` do `STOP` inicial.
- **Controles:** segure os botões táteis ou use **WASD / setas**. Soltar o controle, pressionar **PARAR**, **Espaço** ou **Esc**, abrir **Conexão/Diagnóstico** ou trocar de aba envia `STOP`. Em caso de queda, a reconexão continua manual (com botão rápido **Reconectar** na barra de alerta).
- **Câmera frontal (ESP32-CAM):** exibe o fluxo MJPEG de `http://192.168.4.1:82/stream` (porta 82) com a resolução real e a média de FPS, **Mira frontal** vetorial opcional para alinhamento do mecanismo de 25 cm, botão **Recarregar** independente do WebSocket e modo **Tela cheia**.
- **Identidade Titans e legibilidade externa:** usa exclusivamente a paleta oficial do MIV e o elmo em proporção oficial (altura em múltiplos de 5, respiro ≥ 11%, sem sombra ou transparência), com alternância em 1 toque entre **tema escuro** e **tema claro** (alto contraste para operação às 10h sob sol direto).
- **Apoio ao round (Edital §5):** cronômetro regressivo de **15:00** com seleção de round (`R1`, `R2`, `R3`) e painel **Placar** com os valores do edital (+1 balão azul, +2 balão vermelho, +4 Balloone adversário).
- **Diagnóstico e CSV:** em **Diagnóstico**, acompanhe RTT atual, mediana, p95, máximo, a média de FPS do vídeo (contada pelo robô e lida em `http://192.168.4.1/fps` a cada 2 s), histórico gráfico contra os 500 ms em que o robô para, log de eventos da sessão e exportação em **Exportar CSV** (`balloone-rtt.csv`, últimos 200 ACK, sem credenciais). Os testes feitos estão em [`docs/rede/testes.md`](../docs/rede/testes.md).

## Para quem programa a interface

Esta parte não é necessária para pilotar. Requer **Node.js 22.12.0** ou mais recente. Na primeira vez, na raiz do repositório e com internet, instale as ferramentas:

```sh
npm ci
```

**Ver as mudanças na hora, sem gravar o robô:** rode `npm run dev`, conecte o notebook ao Wi-Fi `BALLOONE_G5` (senha `123456789`) e abra [http://127.0.0.1:5173](http://127.0.0.1:5173). Em **Conexão**, mantenha o IP `192.168.4.1` e clique em **Conectar**.

**Testar:** rode `npx playwright install chromium` (só na primeira vez) e `npm test`. A suíte em `tests/pilotagem.spec.ts` executa **10 testes automatizados** com WebSocket e stream simulados cobrindo autenticação, liberação após `ACK`, queda após 5 s sem `ACK`, `Escape`, CSV, tema escuro/claro, mira, placar, conformidade do elmo MIV e responsividade em notebook e tablet.

**Levar a mudança para o robô:** rode `npm run firmware` e grave o firmware de novo (veja o [README do firmware](../firmware/README.md)). O comando faz o build em `interface/dist/` e gera `firmware/balloone/paginas.h`, com os arquivos compactados. Sem esse passo, o robô continua mostrando a versão antiga.
