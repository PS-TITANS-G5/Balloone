# Produto — Balloone · Grupo 5 (PS Titans 2026/2)

Documento de referência geral do produto **Balloone G5**, reunindo contexto da competição, requisitos-chave, arquitetura integrada, responsabilidades de cada subsistema, riscos conhecidos e pendências para todas as áreas do grupo (Mecânica, Eletrônica, Firmware, Redes e Interface).

---

## 1. Visão Geral e Contexto da Competição

- **Projeto:** **Balloone**, robô móvel controlado remotamente com visão frontal em primeira pessoa (FPV via ESP32-CAM), mecanismo frontal de estouro de balões e suporte traseiro para o próprio balão.
- **Contexto:** Etapa final do Processo Seletivo Trainee 2026/2 da **Equipe de Robótica Titans** (UnB Gama – FCTE).
- **Competição final:** **12 de dezembro de 2026, às 10h** (adiada; era 5 de dezembro), ao ar livre na **Praça Solar da UnB Gama – FCTE** (relatório final até **4 de dezembro de 2026**).
- **Dinâmica dos rounds (Edital §5):**
  - **3 rounds** simultâneos entre os 5 grupos, com duração máxima de **15 minutos** cada.
  - **Rounds 1 e 2:** coleta de ~15 balões distribuídos pela arena (parte visível aos operadores e parte fora da linha de visão direta, exigindo navegação pela câmera) + disputa direta entre robôs.
  - **Round 3:** batalha direta entre os Balloones participantes.
  - **Pontuação:** balão azul da arena (**1 pt**), balão vermelho da arena (**2 pts**), balão de Balloone adversário (**4 pts**).
  - **Regras operacionais críticas:** até **1 operador** por robô; o balão vermelho próprio deve ficar **100% exposto**; se estourar, o robô para a participação, troca o balão e retorna do mesmo ponto; contato físico permitido apenas entre robôs.

---

## 2. Visão Integrada por Subsistema

### 2.1 Mecânica (`mecanica/`)
- **Concepção:** chassi em dois níveis modelado em Autodesk Fusion (**Base Inferior** com colunas + **Plataforma Superior** com encaixes integrados para a haste do balão e o espeto frontal), priorizando baixo centro de massa, rigidez a colisões e manutenção rápida entre rounds.
- **Conformidade dimensional (Edital §6.2):**
  - Comprimento da estrutura: **19,0 cm** (limite: 23,0 cm).
  - Largura total com rodas: **18,8 cm** (limite: 20,0 cm).
  - Projeção horizontal do ataque frontal: **23,3 cm** (limite: 25,0 cm).
  - Extremidade superior do suporte do balão: **10,0 cm** do solo (centro do balão a ~11,0 cm acima).
- **Tração e nivelamento:** tração diferencial com 2 motores DC 3–6 V com redução e rodas emborrachadas de 63 mm + rodízio metálico dianteiro de 25 mm nivelado por ressalto na base.
- **Manutenibilidade:** fixação padronizada com parafusos rosca soberba (furos guia 2,6 mm), espaçadores de 3–5 mm para placas, recorte *snap-in* para chave gangorra e acesso ao suporte de baterias sem obstrução.
- **Estado atual:** chassi impresso em 3D, montagem física concluída com suporte definitivo da ESP32-CAM e validada em testes de chão (08/12 e 11/12).

### 2.2 Eletrônica (`eletronica/`)
- **Controlador único:** Freenove **ESP32-WROVER-DEV v1.6** com câmera OV2640 (atende Edital §4.2 e §10.1).
- **Atuação e sinalização (esquemático de 17/11):**
  - **Ponte H (L298N):** `IO13` (IN1), `IO14` (IN2) para motor P1; `IO32` (IN3), `IO33` (IN4) para motor P2.
  - **LED verde (alimentação):** ligado diretamente ao barramento regulado de 5 V.
  - **LED branco (conexão sem fio):** `IO2` com resistor de 330 Ω, visível externamente. O LED vermelho previsto queimou e foi trocado.
- **Alimentação e segurança física:** células 18650 em suporte removível, fusível, chave física gangorra liga/desliga e regulador step-down de 5 V.
- **Montagem (Edital §10.2):** placa perfurada ou fenolite cobreada (protoboard proibida na entrega final), com placa em soquete e conectores removíveis para troca sem solda.

### 2.3 Firmware (`firmware/`)
- **Código:** `firmware/balloone/balloone.ino`, compilado via PlatformIO (`platformio.ini`).
- **Função atual:** sobe o Access Point Wi-Fi `BALLOONE_G5` (canal 6, IP `192.168.4.1`, 1 cliente por vez), entrega a interface na **porta 80** (`/` e, de reserva, `/simples`) e a média de quadros em `/fps`, recebe comandos por WebSocket na **porta 81** e transmite o vídeo MJPEG em `/stream` na **porta 82** (QVGA 320×240, JPEG quality 16, ~14 FPS máx.).
- **Segurança em software:** exige `STOP` autenticado para iniciar sessão, valida sequência estritamente crescente, recusa segundo cliente (`ERR:BUSY`) para os motores após **0,5 s** sem comandos válidos (`FAILSAFE_STOP`) e encerra a sessão após **5 s** (`FAILSAFE_TIMEOUT`).
- **Estado atual:** motores e LED de conexão funcionando no robô montado (testado em 8/12 e 11/12).

### 2.4 Comunicação e Rede (`docs/rede/`)
- **Topologia atual:** Wi-Fi puro em modo AP na própria ESP32-CAM (Bluetooth descartado em 03/11 para não dividir o rádio com o Wi-Fi).
- **Protocolo de comandos (WebSocket, porta 81):** cliente envia `token,sequência,comando` (`FWD`, `BACK`, `LEFT`, `RIGHT`, `STOP`) a cada 100 ms; placa responde `ACK:seq:ms:CMD` ou `ERR:...`.
- **Protocolo de vídeo (HTTP, porta 82):** `multipart/x-mixed-replace` (MJPEG) em `/stream`, evitando propagação de erro entre quadros perdidos.
- **Validação:** testes feitos e não feitos em `docs/rede/testes.md`. O FPS ficou entre 11 e 13 (lembrado depois do teste); o atraso não foi medido.

### 2.5 Interface do Piloto (`interface/`)
- **Dispositivos de operação:** **notebook** (teclado `WASD`/setas + `Espaço`/`Esc` + mouse) e **tablet ou celular** (empunhadura bimanual tátil em paisagem ou retrato), entregue pelo próprio robô em `http://192.168.4.1` (no desenvolvimento, roda via Vite em `http://127.0.0.1:5173`), **100% offline** na rede `BALLOONE_G5` (incluindo fontes WOFF2 auto-hospedadas).
- **Identidade visual:** conformidade integral com o MIV Titans (fevereiro de 2020, detalhado em `docs/DESIGN.md`), com alternância em 1 toque entre **tema escuro** (bancada/sombra) e **tema claro de alto contraste** (operação sob sol direto às 10h na Praça Solar).
- **Recursos operacionais:** vídeo frontal com leitura de resolução real e média de FPS (`/fps`), mira frontal vetorial opcional, recarregamento independente do vídeo, tela cheia, cronômetro de 15:00 (`R1`/`R2`/`R3`), placar do edital (+1/+2/+4), gráfico RTT ao vivo contra os 500 ms em que o robô para, log de eventos, botão rápido de reconexão manual e exportação CSV (`balloone-rtt.csv`).
- **Qualidade:** suíte automatizada com **11 testes Playwright** (`npm test`).

---

## 3. Mapa Rápido da Documentação no Repositório

- **Requisitos do edital:** `docs/requisitos.md`
- **Arquitetura e diagrama de blocos:** `docs/arquitetura.md`
- **Sistema visual e MIV Titans:** `docs/DESIGN.md`
- **Comunicação e testes:** `docs/rede/README.md`, `docs/rede/testes.md`
- **Subsistemas:** `mecanica/README.md`, `eletronica/README.md`, `firmware/README.md`, `interface/README.md`
- **Gestão, tarefas e atas de decisão:** Notion do Grupo 5.
