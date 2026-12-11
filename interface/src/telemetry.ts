import { Connection, type Sample } from './connection';

export type LinkHealth = 'idle' | 'good' | 'warn' | 'critical';

export interface TelemetrySummary {
  latest: number | null;
  median: number | null;
  p95: number | null;
  max: number | null;
  count: number;
  health: LinkHealth;
  healthLabel: string;
}

const rttFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

export function formatMs(value: number | null): string {
  return value === null ? '-' : `${rttFormat.format(value)} ms`;
}

export function summarizeTelemetry(samples: Sample[], isReady: boolean): TelemetrySummary {
  const count = samples.length;
  if (!count) {
    return {
      latest: null,
      median: null,
      p95: null,
      max: null,
      count: 0,
      health: 'idle',
      healthLabel: isReady ? 'Aguardando' : 'Offline',
    };
  }

  const latest = samples[count - 1].rtt;
  const sorted = samples.map(sample => sample.rtt).sort((a, b) => a - b);
  const median = sorted[Math.ceil(0.5 * count) - 1];
  const p95 = sorted[Math.ceil(0.95 * count) - 1];
  const max = sorted[count - 1];

  let health: LinkHealth = 'idle';
  let healthLabel = 'Offline';
  if (isReady) {
    if (latest >= 250) {
      health = 'critical';
      healthLabel = 'Crítico';
    } else if (latest >= 120) {
      health = 'warn';
      healthLabel = 'Atenção';
    } else {
      health = 'good';
      healthLabel = 'Estável';
    }
  }

  return { latest, median, p95, max, count, health, healthLabel };
}

export function renderRttChart(svg: SVGSVGElement, samples: Sample[]) {
  const width = 480;
  const height = 96;
  const padX = 8;
  const padTop = 12;
  const padBottom = 14;
  const plotH = height - padTop - padBottom;
  const ceiling = Connection.ACK_TIMEOUT;
  const recent = samples.slice(-60);
  const maxValue = Math.max(ceiling, ...recent.map(s => s.rtt));

  const yFor = (ms: number) => padTop + plotH - Math.min(1, ms / maxValue) * plotH;
  const limitY = yFor(ceiling);

  const parts: string[] = [];
  parts.push(
    `<line class="chart-limit" x1="${padX}" y1="${limitY.toFixed(1)}" x2="${width - padX}" y2="${limitY.toFixed(1)}" />`
  );
  parts.push(
    `<text class="chart-limit-label" x="${width - padX}" y="${Math.max(10, limitY - 3).toFixed(1)}" text-anchor="end">Watchdog ${ceiling} ms</text>`
  );

  if (recent.length >= 2) {
    const stepX = (width - padX * 2) / (recent.length - 1);
    const points = recent
      .map((sample, index) => `${(padX + index * stepX).toFixed(1)},${yFor(sample.rtt).toFixed(1)}`)
      .join(' ');
    const area = `${padX},${padTop + plotH} ${points} ${(padX + (recent.length - 1) * stepX).toFixed(1)},${padTop + plotH}`;
    parts.push(`<polygon class="chart-area" points="${area}" />`);
    parts.push(`<polyline class="chart-line" points="${points}" />`);

    const last = recent[recent.length - 1];
    const lastX = padX + (recent.length - 1) * stepX;
    const lastY = yFor(last.rtt);
    parts.push(`<circle class="chart-dot" cx="${lastX.toFixed(1)}" cy="${lastY.toFixed(1)}" r="3.5" />`);
  } else if (recent.length === 1) {
    const y = yFor(recent[0].rtt);
    parts.push(`<circle class="chart-dot" cx="${(width / 2).toFixed(1)}" cy="${y.toFixed(1)}" r="4" />`);
  } else {
    parts.push(
      `<text class="chart-empty-label" x="${width / 2}" y="${(height / 2 + 4).toFixed(1)}" text-anchor="middle">Sem amostras de RTT nesta sessão</text>`
    );
  }

  svg.innerHTML = parts.join('');
}
