---
name: Balloone G5 - Cockpit Titans
description: Sistema visual em conformidade integral com o MIV Titans (fev/2020) para pilotagem FPV em notebook e tablet
colors:
  titans-red: "#C72612"
  titans-gold: "#D0830F"
  titans-wine: "#560204"
  titans-brown: "#1A0001"
  titans-orange: "#D66A2A"
  titans-salmon: "#D7604C"
  white: "#FFFFFF"
  black: "#000000"
---

# Design System: Balloone G5 · Titans

## Overview

Interface em modo **Operate** para pilotagem FPV de robô de competição. Preserva rigorosamente a identidade visual oficial da Titans (MIV, fevereiro de 2020) em dois temas selecionáveis em 1 toque:
- **Tema Escuro (padrão):** base Marrom `#1A0001`, superfícies Vinho `#560204`, foco total no fluxo de vídeo sobre `#000000`.
- **Tema Claro (Alto Contraste):** base Branco `#FFFFFF`, topo Vinho `#560204` e texto Preto `#000000` para máxima legibilidade sob sol direto às 10h na Praça Solar da UnB FCTE.

## Colors

Tokens oficiais em `interface/titans-tokens.css` (HEX/RGB exatos das pp. 2 e 9 do MIV):
- **Principais (Logotipo de Batalha):** Vermelho `#C72612` (PARAR, assinatura), Vinho `#560204` (estrutura, barra superior), Dourado `#D0830F` (estado pronto, comando pressionado, ação primária).
- **Secundárias:** Branco `#FFFFFF` e Preto `#000000`.
- **Complementares oficiais:** Marrom `#1A0001`, Laranja `#D66A2A` (alerta de latência/tempo), Salmão `#D7604C` (falha de conexão em modo escuro).

## Brand Mark (MIV pp. 3–8)

- Ativo oficial: `interface/public/titans-elmo.png` (Ícone Flat do Logotipo de Batalha).
- Altura estritamente em **múltiplos de 5** (`50px` desktop, `45px` tablet, `40px` compacto; mínimo web `20px`).
- Espaço de respiro (`>= 11%` da altura em todos os lados).
- Proibições cumpridas: sem sombra, sem rotação, sem deformação, sem transparência (`opacity: 1`), sem recoloração.

## Typography (100% Offline)

Fontes WOFF2 auto-hospedadas em `interface/public/fonts/`:
- **Display / Identidade:** `Chakra Petch` (600, 700) apenas em títulos de identificação e placar.
- **Interface / Controles:** `IBM Plex Sans` (400–700).
- **Telemetria / Cronômetro / Teclas:** `JetBrains Mono` (500–700) com `tabular-nums`.

## Layout & Responsividade

- **Notebook (1280–1680px):** cockpit 3 colunas em `100svh` sem rolagem; dicas de teclas (`WASD / Setas / ESPAÇO`).
- **Tablet Paisagem (880–1140px):** empunhadura bimanual sem rolagem (polegar esquerdo = Giro; polegar direito = Tração + PARAR); keycaps ocultos automaticamente em telas táteis.
- **Tablet Retrato (<= 820px):** vídeo amplo no topo, deck bimanual dividido logo abaixo.
