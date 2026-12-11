import './styles.css';
import { CompetitionState, type BalloonKind, type RoundNumber } from './competition';
import { Connection, type Phase } from './connection';
import { bindControls } from './controls';
import { validHost } from './protocol';
import { formatMs, renderRttChart, summarizeTelemetry } from './telemetry';

const element = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const host = element<HTMLInputElement>('host');
const token = element<HTMLInputElement>('token');
const panel = element('connection-panel');
const diagnostics = element('diagnostics');
const scoreboard = element('scoreboard-panel');
const video = element<HTMLImageElement>('video');
const videoViewport = element('video-viewport');
const reticle = element('reticle');
const reticleToggle = element<HTMLButtonElement>('reticle-toggle');
const videoReload = element<HTMLButtonElement>('video-reload');
const videoFullscreen = element<HTMLButtonElement>('video-fullscreen');
const guidance = element('guidance');
const quickReconnect = element<HTMLButtonElement>('quick-reconnect');
const settings = element<HTMLButtonElement>('settings');
const scoreboardToggle = element<HTMLButtonElement>('scoreboard-toggle');
const diagnosticsToggle = element<HTMLButtonElement>('diagnostics-toggle');
const themeToggle = element<HTMLButtonElement>('theme-toggle');
const connectButton = element<HTMLButtonElement>('connect');
const formError = element('form-error');
const rttChart = document.getElementById('rtt-chart') as unknown as SVGSVGElement;
const directionButtons = document.querySelectorAll<HTMLButtonElement>('[data-cmd]');

const phases: Record<Phase, string> = {
  disconnected: 'Desconectado',
  connecting: 'Conectando…',
  authenticating: 'Validando conexão…',
  ready: 'Controle pronto',
  fault: 'Falha de conexão',
};

const roundRules: Record<RoundNumber, string> = {
  1: 'Round 1 (15 min): coleta de balões na arena + disputa entre robôs.',
  2: 'Round 2 (15 min): coleta de balões na arena + disputa entre robôs.',
  3: 'Round 3 (15 min): batalha direta entre os Balloones participantes.',
};

const connection = new Connection(render);
const competition = new CompetitionState(renderCompetition);

let previousPhase: Phase = 'disconnected';
let videoState: 'inactive' | 'requested' | 'live' | 'error' = 'inactive';
let videoResolution = '';
let videoFps = '';
let fpsPending = false;
let activeHost =
  validHost(location.hostname) && !location.hostname.startsWith('127.') ? location.hostname : '192.168.4.1';
host.value = activeHost;

const panelsClosed = () => panel.hidden && diagnostics.hidden;
const canMove = () => connection.phase === 'ready' && panelsClosed() && !document.hidden;

const halt = bindControls(
  canMove,
  command => connection.move(command),
  () => connection.stop(),
  () => {
    if (!panel.hidden) togglePanel(false);
    if (!diagnostics.hidden) toggleDiagnostics(false);
    if (!scoreboard.hidden) toggleScoreboard(false);
  }
);

function applyTheme(theme: 'dark' | 'light') {
  const isLight = theme === 'light';
  if (isLight) {
    document.documentElement.dataset.theme = 'light';
  } else {
    delete document.documentElement.dataset.theme;
  }
  themeToggle.setAttribute('aria-pressed', String(isLight));
  themeToggle.setAttribute(
    'aria-label',
    isLight ? 'Alternar para tema escuro' : 'Alternar para tema claro'
  );
  element('theme-label').textContent = isLight ? 'Escuro' : 'Claro';
  element('theme-icon').setAttribute('href', isLight ? '#moon' : '#sun');
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) metaTheme.setAttribute('content', isLight ? '#560204' : '#1a0001');
  try {
    localStorage.setItem('balloone-theme', theme);
  } catch {
    /* Storage optional */
  }
}

function togglePanel(open: boolean) {
  halt();
  panel.hidden = !open;
  settings.setAttribute('aria-expanded', String(open));
  if (open) {
    scoreboard.hidden = true;
    scoreboardToggle.setAttribute('aria-expanded', 'false');
  }
  render();
  if (open) host.focus();
}

function toggleDiagnostics(open: boolean) {
  halt();
  diagnostics.hidden = !open;
  diagnosticsToggle.setAttribute('aria-expanded', String(open));
  render();
  if (open) diagnostics.scrollIntoView({ block: 'nearest' });
}

function toggleScoreboard(open: boolean) {
  scoreboard.hidden = !open;
  scoreboardToggle.setAttribute('aria-expanded', String(open));
  if (open) {
    panel.hidden = true;
    settings.setAttribute('aria-expanded', 'false');
  }
  render();
}

function requestVideo() {
  videoState = 'requested';
  videoResolution = '';
  videoFps = '';
  video.hidden = false;
  video.src = `http://${activeHost}:82/stream?session=${Date.now()}`;
  connection.log('info', `Solicitando vídeo em http://${activeHost}:82/stream`);
  renderVideo();
  renderEvents();
}

function renderVideo() {
  const offline = videoState === 'inactive';
  const failed = videoState === 'error';
  const live = videoState === 'live';

  const statusBadge = element('video-status');
  statusBadge.textContent = offline
    ? 'Inativa'
    : failed
      ? 'Indisponível'
      : live
        ? 'Ao vivo'
        : 'Conectando…';
  statusBadge.dataset.video = live ? 'live' : failed ? 'error' : 'idle';

  const hudRes = element('hud-res');
  hudRes.textContent = [videoResolution, videoFps].filter(Boolean).join('\n');
  hudRes.hidden = !hudRes.textContent;
  element('video-res').textContent = videoResolution || (live ? 'Ativo' : offline ? '-' : 'Indisponível');
  element('video-fps').textContent = videoFps || '-';

  videoReload.disabled = connection.phase !== 'ready';
  element('video-empty').hidden = !offline && !failed;
  element('video-hud').hidden = offline || failed;
  element('video-title').textContent = failed ? 'Câmera indisponível' : 'Câmera em espera';
  element('video-message').textContent = failed
    ? 'Confira a ESP32-CAM e tente novamente. O canal de controle WebSocket permanece independente.'
    : 'Conecte ao robô na rede BALLOONE_G5 para iniciar o vídeo frontal e liberar a pilotagem.';
  element('video-action').textContent = failed ? 'Tentar câmera novamente' : 'Configurar conexão';
}

// O robô conta os quadros que envia e responde a média em /fps (porta 80).
// Como o vídeo vai por TCP, o que sai do robô chega na tela.
async function updateFps() {
  if (videoState !== 'live' || fpsPending) return;
  fpsPending = true;
  try {
    const response = await fetch(`http://${activeHost}/fps`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(1500),
    });
    const fps = Number(await response.text());
    if (response.ok && Number.isFinite(fps) && videoState === 'live') {
      videoFps = `${fps.toFixed(1).replace('.', ',')}\u00a0FPS`; // espaço que não quebra a linha
      renderVideo();
    }
  } catch {
    /* Sem resposta: mantém o último valor. */
  } finally {
    fpsPending = false;
  }
}

function updateSession(phase: Phase) {
  if (phase === previousPhase) return;

  const wasReady = previousPhase === 'ready';
  previousPhase = phase;
  if (phase === 'ready') {
    panel.hidden = true;
    settings.setAttribute('aria-expanded', 'false');
    settings.focus();
    requestVideo();
  } else if (phase === 'disconnected' || phase === 'fault') {
    videoState = 'inactive';
    videoResolution = '';
    videoFps = '';
    video.removeAttribute('src');
    video.hidden = true;
    renderVideo();
    if (wasReady) halt();
  }
}

function renderEvents() {
  const list = element('event-log');
  if (!connection.events.length) {
    list.innerHTML = '<li class="event-empty">Nenhum evento registrado ainda.</li>';
    return;
  }
  list.innerHTML = '';
  for (const item of connection.events) {
    const li = document.createElement('li');
    li.dataset.level = item.level;
    const time = document.createElement('span');
    time.className = 'event-time';
    time.textContent = item.time;
    const text = document.createElement('span');
    text.textContent = item.text;
    li.append(time, text);
    list.append(li);
  }
}

function renderCompetition() {
  element('round-cycle').textContent = `R${competition.round}`;
  element('round-timer').textContent = competition.formattedTime;
  element('round-pill').dataset.urgency = competition.urgency;
  element('round-toggle').setAttribute(
    'aria-label',
    competition.running ? 'Pausar cronômetro do round' : 'Iniciar cronômetro do round'
  );
  element('round-toggle-icon').setAttribute('href', competition.running ? '#pause' : '#play');
  element('round-rule-hint').textContent = roundRules[competition.round];

  element('count-blue').textContent = String(competition.counts.blue);
  element('count-red').textContent = String(competition.counts.red);
  element('count-enemy').textContent = String(competition.counts.enemy);
  element('score-total-value').textContent = `${competition.totalPoints} pts`;
  element('score-badge').textContent = String(competition.totalPoints);
  element<HTMLButtonElement>('score-undo').disabled = !competition.canUndo;
}

function renderDiagnostics() {
  const summary = summarizeTelemetry(connection.samples, connection.phase === 'ready');

  const liveRtt = element('live-rtt');
  liveRtt.textContent = formatMs(summary.latest);
  liveRtt.parentElement!.dataset.health = summary.health;

  element('latest-rtt').textContent = formatMs(summary.latest);
  element('median').textContent = formatMs(summary.median);
  element('p95').textContent = formatMs(summary.p95);
  element('max-rtt').textContent = formatMs(summary.max);
  element('sample-count').textContent = String(summary.count);
  element('ack-age').textContent =
    connection.phase === 'ready' ? `${Math.round(performance.now() - connection.lastAck)} ms` : '-';
  element('drops').textContent = String(connection.drops);
  element('diag-health').textContent = summary.healthLabel;
  element('hud-health').textContent =
    summary.latest === null ? summary.healthLabel : `${formatMs(summary.latest)} · ${summary.healthLabel}`;
  element<HTMLButtonElement>('export').disabled = !summary.count;

  renderRttChart(rttChart, connection.samples);
  renderEvents();
}

function render() {
  const { phase, message, requested } = connection;
  updateSession(phase);

  document.body.dataset.state = phase;
  element('status').textContent = phases[phase];

  const activeCommand = phase === 'ready' ? requested : 'STOP';
  element('active-cmd').textContent = activeCommand;
  const hudVector = element('hud-vector');
  hudVector.textContent = activeCommand;
  hudVector.dataset.active = String(activeCommand !== 'STOP');
  element('hud-seq').textContent = `#${connection.ackSequence}`;

  guidance.parentElement!.hidden = phase === 'disconnected';
  guidance.textContent =
    phase === 'ready' && !panelsClosed()
      ? 'Movimento bloqueado. Feche os painéis de conexão e diagnóstico para pilotar.'
      : message;

  const canQuickReconnect =
    phase === 'fault' && validHost(host.value.trim()) && /^[\x21-\x2B\x2D-\x7E]{1,64}$/.test(token.value);
  quickReconnect.hidden = !canQuickReconnect;

  if (phase === 'fault' && !panel.hidden) formError.textContent = message;

  const connecting = phase === 'connecting' || phase === 'authenticating';
  connectButton.disabled = host.disabled = token.disabled = connecting || phase === 'ready';
  connectButton.textContent = connecting ? 'Conectando…' : 'Conectar';
  element<HTMLButtonElement>('disconnect').disabled = phase === 'disconnected' || phase === 'fault';
  videoReload.disabled = phase !== 'ready';

  const movementEnabled = canMove();
  for (const button of directionButtons) {
    button.disabled = !movementEnabled;
    button.dataset.held = String(movementEnabled && button.dataset.cmd === requested);
  }

  element('robot-host').textContent = activeHost;
  renderDiagnostics();
}

function attemptConnect() {
  if (['connecting', 'authenticating', 'ready'].includes(connection.phase)) return;
  const ip = host.value.trim();
  const validIp = validHost(ip);
  const validToken = /^[\x21-\x2B\x2D-\x7E]{1,64}$/.test(token.value);
  host.setAttribute('aria-invalid', String(!validIp));
  token.setAttribute('aria-invalid', String(!validToken));
  if (!validIp) {
    formError.textContent = 'Informe um IPv4 válido, com quatro números de 0 a 255.';
    host.focus();
    return;
  }
  if (!validToken) {
    formError.textContent =
      'Informe o token do firmware, com até 64 caracteres ASCII, sem espaços ou vírgulas.';
    token.focus();
    return;
  }
  if (location.protocol === 'https:') {
    formError.textContent = 'Abra esta interface por HTTP na rede local do robô para conectar.';
    return;
  }
  formError.textContent = '';
  activeHost = ip;
  halt();
  connection.connect(activeHost, token.value);
}

settings.addEventListener('click', () => togglePanel(Boolean(panel.hidden)));
element('connection-close').addEventListener('click', () => togglePanel(false));

diagnosticsToggle.addEventListener('click', () => toggleDiagnostics(Boolean(diagnostics.hidden)));
element('diagnostics-close').addEventListener('click', () => toggleDiagnostics(false));

scoreboardToggle.addEventListener('click', () => toggleScoreboard(Boolean(scoreboard.hidden)));
element('scoreboard-close').addEventListener('click', () => toggleScoreboard(false));

themeToggle.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  applyTheme(next);
});

element('toggle-token').addEventListener('click', () => {
  const visible = token.type === 'text';
  token.type = visible ? 'password' : 'text';
  const btn = element('toggle-token');
  btn.setAttribute('aria-pressed', String(!visible));
  btn.setAttribute('aria-label', visible ? 'Mostrar token' : 'Ocultar token');
});

reticleToggle.addEventListener('click', () => {
  const active = reticle.hasAttribute('hidden');
  reticle.toggleAttribute('hidden', !active);
  reticleToggle.setAttribute('aria-pressed', String(active));
});

videoReload.addEventListener('click', () => {
  if (connection.phase === 'ready') requestVideo();
});

videoFullscreen.addEventListener('click', () => {
  if (document.fullscreenElement) {
    document.exitFullscreen?.().catch(() => {});
  } else {
    videoViewport.requestFullscreen?.().catch(() => {});
  }
});

element('video-action').addEventListener('click', () =>
  videoState === 'error' ? requestVideo() : togglePanel(true)
);

video.addEventListener('load', () => {
  if (videoState !== 'requested' && videoState !== 'live') return;
  videoState = 'live';
  if (video.naturalWidth > 0 && video.naturalHeight > 0) {
    videoResolution = `${video.naturalWidth}×${video.naturalHeight}`;
  }
  connection.log('info', `Vídeo ativo${videoResolution ? ` (${videoResolution})` : ''}`);
  renderVideo();
  renderEvents();
});

video.addEventListener('error', () => {
  if (videoState !== 'requested' && videoState !== 'live') return;
  videoState = 'error';
  videoResolution = '';
  videoFps = '';
  video.hidden = true;
  connection.log('error', 'Falha ao carregar fluxo de vídeo /stream');
  renderVideo();
  renderEvents();
});

element('connection-form').addEventListener('submit', event => {
  event.preventDefault();
  attemptConnect();
});

quickReconnect.addEventListener('click', () => attemptConnect());

element('disconnect').addEventListener('click', () => {
  halt();
  connection.disconnect();
  settings.focus();
});

element('export').addEventListener('click', () => {
  const csv = [
    'sequence,command,rtt_ms',
    ...connection.samples.map(sample => `${sample.sequence},${sample.command},${sample.rtt.toFixed(2)}`),
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'balloone-rtt.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

element('round-cycle').addEventListener('click', () => {
  const next = ((competition.round % 3) + 1) as RoundNumber;
  competition.setRound(next);
});
element('round-toggle').addEventListener('click', () => competition.toggleTimer());
element('round-reset').addEventListener('click', () => competition.resetTimer());

for (const btn of document.querySelectorAll<HTMLButtonElement>('[data-balloon]')) {
  btn.addEventListener('click', () => competition.addScore(btn.dataset.balloon as BalloonKind));
}
element('score-undo').addEventListener('click', () => competition.undoScore());
element('score-reset').addEventListener('click', () => competition.resetScore());

// Carregar tema salvo
try {
  const saved = localStorage.getItem('balloone-theme');
  if (saved === 'light') applyTheme('light');
} catch {
  /* Ignore storage restrictions */
}

renderCompetition();
render();
renderVideo();
setInterval(updateFps, 2000);
