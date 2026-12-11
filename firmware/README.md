# Firmware

Programa que roda no robô, em `balloone/balloone.ino`. Ele cria a rede Wi-Fi, entrega a tela do piloto, recebe os comandos, transmite o vídeo e aciona os motores e o LED de conexão. A comunicação está explicada em [`docs/rede/README.md`](../docs/rede/README.md).

## Placa

Freenove ESP32-WROVER-DEV v1.6, com câmera OV2640. A câmera usa a pinagem padrão da placa, a mesma do modelo `CAMERA_MODEL_WROVER_KIT` nos exemplos do Arduino.

## Pinos

Conferidos no esquemático (`eletronica/esquematico-eletronica.pdf`).

| Pino | Ligação |
| --- | --- |
| IO13 | IN1 da ponte H (motor P1) |
| IO14 | IN2 da ponte H (motor P1) |
| IO32 | IN3 da ponte H (motor P2) |
| IO33 | IN4 da ponte H (motor P2) |
| IO2 | LED de conexão (branco), com resistor de 330 Ω |

## Como cada comando vira movimento

Cada motor tem dois fios de comando na ponte H. Ligar um faz a roda girar para frente; ligar o outro, para trás; com os dois desligados, a roda para.

| Comando | Roda esquerda | Roda direita | O robô |
| --- | --- | --- | --- |
| `FWD` | frente | frente | anda para frente |
| `BACK` | trás | trás | anda para trás |
| `LEFT` | trás | frente | gira para a esquerda, no lugar |
| `RIGHT` | frente | trás | gira para a direita, no lugar |
| `STOP` | parada | parada | para |

O firmware não controla a velocidade: as rodas giram sempre na velocidade máxima.

Se uma roda girar ao contrário ou os lados estiverem trocados, mude o ajuste no topo do código de 0 para 1 e grave de novo:

- `TROCA_LADOS`: o motor P1 passa a ser a roda direita.
- `INVERTE_P1` e `INVERTE_P2`: invertem o sentido de um motor.

## Segurança

- A conexão começa com `STOP`, e só uma conexão controla o robô por vez.
- Sem comando por 0,5 s, os motores param, mas a conexão continua.
- Sem comando por 5 s, o robô encerra a conexão.
- O LED de conexão fica aceso enquanto um piloto controla o robô.

## Monitor serial

| Mensagem | Significado |
| --- | --- |
| `RESET=...` | Motivo do último reinício. `POWERON`: ligou pela chave ou pelo botão. `BROWNOUT`: a tensão caiu. `PANIC` ou `WATCHDOG`: erro no firmware. |
| `IP=192.168.4.1` | A rede subiu. |
| `MOTOR=FWD` | O comando mudou. |
| `FAILSAFE_STOP` | 0,5 s sem comando: os motores pararam. |
| `FAILSAFE_TIMEOUT` | 5 s sem comando: a conexão foi encerrada. |
| `CAMERA_ERROR`, `PAGE_SERVER_ERROR`, `STREAM_REGISTER_ERROR`, `AP_ERROR` | A câmera, as páginas, o vídeo ou a rede não subiram. |

## Como compilar e gravar

Use o VS Code com a extensão PlatformIO. O `platformio.ini`, na raiz do repositório, já define a placa e as bibliotecas.

1. **Se a interface mudou:** na raiz, rode `npm run firmware`. Ele gera `balloone/paginas.h`, com as páginas que o robô entrega. Não edite esse arquivo à mão.
2. **Compilar:** clique no ✓ da barra azul, embaixo.
3. **Conectar a placa:** se o VS Code roda dentro do WSL, empreste o USB ao WSL. No PowerShell, rode `usbipd attach --wsl --busid <BUSID>`. O BUSID aparece em `usbipd list`. Na primeira vez, rode antes `usbipd bind --busid <BUSID>` como administrador.
4. **Gravar:** clique na seta → da barra azul.
5. **Conferir:** clique na tomada para abrir o monitor serial e aperte o botão de reset da placa. Deve aparecer `IP=192.168.4.1`.

## Limitações

- **Roda gira ao ligar:** uma das rodas gira por um instante quando o robô liga. *Hipótese:* o IO14 solta pulsos durante o boot, antes de o firmware desligar os pinos. A solução fica na eletrônica.
- **Parada garantida:** se o firmware travar, nada desliga os motores.
