# Testes

O que foi testado no robô e o que não foi. Os testes foram de observação: nenhuma medida foi anotada na hora.

## Feitos

| Data | O que | Resultado |
| --- | --- | --- |
| 05/11 | Firmware na placa, com os motores ainda simulados | A rede, os comandos e o vídeo funcionaram. |
| 08/12 | Motores e LED de conexão | O robô anda nas quatro direções pela interface, e o LED acende com o piloto conectado. Às vezes a conexão caía: na época, ela caía depois de 350 ms sem comando. |
| 11/12 | Tela entregue pelo robô, no notebook e no celular | As duas páginas abriram, o vídeo apareceu e o robô andou. No chão, dirigindo por alguns minutos, a conexão não caiu nenhuma vez. |
| 11/12 | Média de FPS, no notebook e no celular | O número aparece embaixo da resolução e no Diagnóstico. Ficou entre 11 e 13 FPS (valor lembrado depois do teste). |
| A cada mudança da interface | 11 testes automáticos (`npm test`) | Passam. Eles simulam o robô e cobrem a conexão, o `ACK`, a queda após 5 s sem `ACK`, as teclas, o CSV, o FPS, os temas e os tamanhos de tela. |

## Não testados

- **Atraso:** a interface mostra o atraso (RTT), mas nenhuma medida foi registrada.
- **Interferência:** o robô não foi testado com outros robôs ligados por perto.
- **Queda do Wi-Fi com o robô andando:** a parada em 0,5 s não foi testada desligando o Wi-Fi. Trocar de aba já envia `STOP`, o que dificulta o teste pelo notebook.
- **Sessão longa:** não houve teste de 15 minutos seguidos.
- **Comandos inválidos na placa:** token errado e comando antes do `STOP` só foram testados na simulação dos testes automáticos.
