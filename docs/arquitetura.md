# Arquitetura

Como as partes do Balloone se ligam. O funcionamento da rede está em [`rede/README.md`](rede/README.md), e os detalhes elétricos, no [esquemático](../eletronica/esquematico-eletronica.pdf).

## Diagrama de blocos

```mermaid
---
config:
  layout: elk
  flowchart:
    curve: step
---
flowchart LR
  subgraph piloto["Piloto"]
    NB["Celular ou notebook<br>(navegador)"]
  end

  subgraph robo["Robô"]
    BAT["Bateria"]
    CHV["Fusível e chave"]
    REG["Regulador 5 V"]
    CAM["Câmera"]
    ESP["Placa ESP32"]
    PH["Ponte H"]
    ME["Motor esquerdo"]
    MD["Motor direito"]
    LV["LED verde<br>(ligado)"]
    LR["LED branco<br>(conexão)"]
  end

  BAT ==> CHV
  CHV ==> REG
  CHV ==> PH
  REG ==>|"5 V"| ESP
  REG ==>|"5 V"| LV
  PH ==> ME
  PH ==> MD

  CAM -->|"imagem"| ESP
  ESP -->|"direção"| PH
  ESP -->|"aceso ou apagado"| LR

  NB <-.->|"tela (HTTP)<br>comandos (WebSocket)<br>vídeo (MJPEG)"| ESP
```

- **Linha grossa:** energia.
- **Linha fina:** sinal elétrico.
- **Linha tracejada:** Wi-Fi. A placa entrega a tela do piloto e o vídeo, e recebe os comandos.

Para mudar o diagrama, edite o texto do bloco `mermaid`. Dá para testar antes em [mermaid.live](https://mermaid.live).

## Manutenção

A placa fica em soquete, a bateria em suporte e os fios em conectores removíveis. Assim, dá para trocar uma peça sem solda. As peças estão no [inventário](../eletronica/inventario-componentes.pdf).

## Riscos

- **Bateria sem proteção:** o grupo decidiu seguir sem BMS (17/11). Nada impede que as células descarreguem demais.
- **Parada garantida:** se o firmware travar, nada desliga os motores.
- **Interferência:** cinco robôs usam a mesma faixa de Wi-Fi. O robô não foi testado com outros ligados por perto.
