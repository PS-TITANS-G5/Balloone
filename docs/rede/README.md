# Comunicação (rede)

Como o celular ou o notebook do piloto conversa com o robô. O código fica em `firmware/balloone/balloone.ino` (lado do robô) e em `interface/` (lado do piloto). Para usar, veja [Usar o robô](../../README.md#usar-o-robô).

**Situação em 11/12:** testado no robô montado, no notebook e no celular. A rede, as páginas, os comandos, o vídeo, os motores e o LED de conexão funcionam. Os testes estão em [testes.md](testes.md).

## Como funciona

O robô cria a própria rede Wi-Fi, e o aparelho do piloto entra nela.

| Item | Valor |
| --- | --- |
| Rede | `BALLOONE_G5`, senha `123456789`, canal 6 |
| Endereço do robô | `192.168.4.1` |
| Aparelhos no Wi-Fi | um por vez |

Pela rede passam três caminhos, cada um numa porta:

| Porta | O que passa | Como |
| --- | --- | --- |
| 80 | A tela do piloto: a principal em `/` e a simples, de reserva, em `/simples` | HTTP. Os arquivos ficam gravados no firmware, compactados. Em `/fps`, o robô responde a média de quadros por segundo do vídeo atual, como `13.6`. |
| 81 | Comandos | WebSocket. A interface envia o comando atual a cada 100 ms, no formato `token,número,comando`, como `balloone,15,FWD`. Os comandos são `FWD`, `BACK`, `LEFT`, `RIGHT` e `STOP`. O robô responde `ACK` ou um erro (`ERR:...`). |
| 82 | Vídeo | MJPEG em `http://192.168.4.1:82/stream`: uma sequência de imagens JPEG, em 320×240, com no máximo cerca de 14 quadros por segundo. |

## Regras de segurança

- A conexão sempre começa com `STOP`.
- Só uma conexão controla o robô por vez. Outra recebe `ERR:BUSY`.
- Um comando com número repetido ou menor que o anterior é recusado.
- Sem comando por 0,5 s, os motores param, mas a conexão continua. Quando os comandos voltam, o robô volta a obedecer.
- Sem comando por 5 s, o robô encerra a conexão. A interface também desiste depois de 5 s sem resposta, e o piloto clica em **Reconectar**.
- Soltar a tecla, trocar de aba ou trocar de janela envia `STOP`.

## Por que assim

- **Wi-Fi puro:** orientação da organização. O Bluetooth dividiria o rádio da placa com o Wi-Fi.
- **Rede do próprio robô:** não depende de roteador, e cada robô fica independente.
- **WebSocket:** mantém uma conexão aberta nos dois sentidos e funciona direto no navegador.
- **MJPEG:** cada quadro é uma imagem independente, então um quadro perdido não estraga os seguintes.
- **Tela entregue pelo robô:** quem pilota não instala nada, e funciona no celular.
- **Vídeo numa porta separada:** o servidor da placa atende um pedido por vez, e o vídeo nunca termina. Na mesma porta das páginas, ele prenderia o servidor.
- **0,5 s e 5 s:** antes, a conexão caía depois de 350 ms sem comando, e qualquer engasgo do Wi-Fi obrigava a reconectar. Parar os motores em 0,5 s mantém a segurança; esperar 5 s para encerrar evita reconexões à toa.

O `estudo.pdf`, feito para o PC1, compara as alternativas em detalhe. Ele propunha Bluetooth para os comandos, opção descartada em 03/11. O registro das decisões fica no Notion.

## Limitações

- **Canal fixo no 6:** com cinco robôs na mesma área, pode haver interferência. Não foi testado.
- **Reconexão manual:** depois de 5 s sem resposta, o piloto precisa clicar em **Reconectar**.
- **Parada garantida:** se o firmware travar, nada desliga os motores.
