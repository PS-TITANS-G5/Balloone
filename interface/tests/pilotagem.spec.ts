import { readFile } from 'node:fs/promises';
import { expect, test, type Page, type WebSocketRoute } from '@playwright/test';

const token = 'token-de-teste';
const streamUrl = /^http:\/\/192\.168\.4\.1:82\/stream\?/;

async function openConnection(page: Page) {
  const commands: string[] = [];
  let robot!: WebSocketRoute;
  await page.routeWebSocket(/^ws:\/\/192\.168\.4\.1:81\/?$/, socket => {
    robot = socket;
    socket.onMessage(message => commands.push(message.toString()));
  });
  await page.route(streamUrl, route =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="240"/>',
    })
  );
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto('/');
  await page.clock.pauseAt(new Date('2026-01-01T01:00:00Z'));
  await page.getByRole('button', { name: 'Conexão', exact: true }).click();
  await page.getByLabel('Token de controle').fill(token);
  await page.getByRole('button', { name: 'Conectar', exact: true }).click();

  await expect.poll(() => commands).toEqual([`${token},1,STOP`]);
  return { commands, robot };
}

test('libera o controle após o ACK inicial, solicita vídeo e para ao soltar', async ({ page }) => {
  const { commands, robot } = await openConnection(page);
  const forward = page.getByRole('button', { name: 'Frente, manter pressionado' });
  await expect(forward).toBeDisabled();

  const videoRequest = page.waitForRequest(streamUrl);
  robot.send('ACK:1:0:STOP');
  await expect(forward).toBeEnabled();
  expect((await videoRequest).method()).toBe('GET');

  await forward.hover();
  await page.mouse.down();
  await expect.poll(() => commands.at(-1)).toBe(`${token},2,FWD`);
  await page.clock.runFor(100);
  await expect.poll(() => commands.at(-1)).toBe(`${token},3,FWD`);
  await page.mouse.up();
  await expect.poll(() => commands.at(-1)).toBe(`${token},4,STOP`);
});

test('mostra a média de FPS que o robô informa em /fps', async ({ page }) => {
  const { robot } = await openConnection(page);
  await page.route('http://192.168.4.1/fps', route =>
    route.fulfill({ contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: '13.6' })
  );
  robot.send('ACK:1:0:STOP');
  await expect(page.locator('#video-status')).toHaveText('Ao vivo');

  await page.clock.runFor(2000);
  await expect(page.locator('#hud-res')).toHaveText('320×240 13,6 FPS');
  await page.getByRole('button', { name: 'Diagnóstico' }).click();
  await expect(page.locator('#video-fps')).toHaveText('13,6 FPS');
});

test('informa a recusa do token e mantém o movimento bloqueado', async ({ page }) => {
  const { robot } = await openConnection(page);
  robot.send('ERR:AUTH_OR_FORMAT');

  await expect(page.getByRole('alert')).toContainText('Token recusado');
  await expect(page.getByRole('button', { name: 'Frente, manter pressionado' })).toBeDisabled();
});

test('mantém a conexão em falhas curtas, bloqueia após 5 s sem ACK e permite reconexão rápida', async ({ page }) => {
  const { commands, robot } = await openConnection(page);
  const forward = page.getByRole('button', { name: 'Frente, manter pressionado' });
  robot.send('ACK:1:0:STOP');
  await expect(forward).toBeEnabled();
  await page.keyboard.down('ArrowUp');
  await expect.poll(() => commands.at(-1)).toBe(`${token},2,FWD`);

  await page.clock.runFor(400);
  await expect(forward).toBeEnabled();

  await page.clock.runFor(4800);
  await expect(page.getByText('Falha de conexão', { exact: true })).toBeVisible();
  await expect(forward).toBeDisabled();
  await page.keyboard.up('ArrowUp');

  const quickReconnect = page.getByRole('button', { name: 'Reconectar', exact: true });
  await expect(quickReconnect).toBeVisible();
});

test('exporta sequência, comando e RTT em CSV', async ({ page }) => {
  const { robot } = await openConnection(page);
  await page.clock.runFor(25);
  robot.send('ACK:1:0:STOP');
  await expect(page.getByText('Controle pronto', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Diagnóstico' }).click();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Exportar CSV' }).click();

  const csv = await download;
  expect(csv.suggestedFilename()).toBe('balloone-rtt.csv');
  expect(await readFile(await csv.path(), 'utf8')).toBe('sequence,command,rtt_ms\r\n1,STOP,25.00');
});

test('tecla Escape envia STOP e fecha painéis abertos', async ({ page }) => {
  const { commands, robot } = await openConnection(page);
  robot.send('ACK:1:0:STOP');
  await expect(page.getByText('Controle pronto', { exact: true })).toBeVisible();

  await page.keyboard.down('w');
  await expect.poll(() => commands.at(-1)).toBe(`${token},2,FWD`);
  await page.keyboard.press('Escape');
  await expect.poll(() => commands.at(-1)).toBe(`${token},3,STOP`);
  await page.keyboard.up('w');

  await page.getByRole('button', { name: 'Diagnóstico' }).click();
  await expect(page.locator('#diagnostics')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#diagnostics')).toBeHidden();
});

test('alterna tema escuro/claro, mira frontal e placar do edital', async ({ page }) => {
  await page.goto('/');

  // Tema claro / escuro
  await page.getByRole('button', { name: /Alternar para tema claro/i }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.getByRole('button', { name: /Alternar para tema escuro/i }).click();
  await expect(page.locator('html')).not.toHaveAttribute('data-theme', 'light');

  // Mira frontal
  const reticle = page.locator('#reticle');
  await expect(reticle).toBeHidden();
  await page.getByRole('button', { name: /Alternar mira/i }).click();
  await expect(reticle).toBeVisible();

  // Placar Edital (§5.3: azul +1, vermelho +2, adversário +4)
  await page.getByRole('button', { name: /Placar/i }).click();
  await page.getByRole('button', { name: /Balão azul/i }).click();
  await page.getByRole('button', { name: /Balão vermelho/i }).click();
  await page.getByRole('button', { name: /Balloone adversário/i }).click();
  await expect(page.locator('#score-total-value')).toHaveText('7 pts');
  await page.getByRole('button', { name: 'Desfazer' }).click();
  await expect(page.locator('#score-total-value')).toHaveText('3 pts');
  await page.getByRole('button', { name: 'Zerar' }).click();
  await expect(page.locator('#score-total-value')).toHaveText('0 pts');

  // Cronômetro 15:00 e alternância de rounds
  await expect(page.locator('#round-timer')).toHaveText('15:00');
  await page.getByRole('button', { name: /Alternar round/i }).click();
  await expect(page.locator('#round-cycle')).toHaveText('R2');
});

for (const viewport of [
  { name: 'notebook 1366x768', width: 1366, height: 768 },
  { name: 'tablet paisagem 1024x768', width: 1024, height: 768 },
  { name: 'tablet retrato 768x1024', width: 768, height: 1024 },
  { name: 'paisagem compacta 880x360', width: 880, height: 360 },
]) {
  test(`responsividade e conformidade MIV em ${viewport.name}`, async ({ page }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.goto('/');

    // Sem rolagem horizontal
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);

    // Conformidade MIV do elmo: altura múltiplo de 5, mínimo web 20px, sem opacidade reduzida, sem sombra
    const brand = await page.locator('.brand-mark').evaluate(img => {
      const style = getComputedStyle(img);
      const rect = img.getBoundingClientRect();
      return {
        height: Math.round(rect.height),
        opacity: Number(style.opacity),
        boxShadow: style.boxShadow,
        filter: style.filter,
      };
    });
    expect(brand.height).toBeGreaterThanOrEqual(20);
    expect(brand.height % 5).toBe(0);
    expect(brand.opacity).toBe(1);
    expect(brand.boxShadow).toBe('none');
    expect(brand.filter).toBe('none');

    // Alvos táteis mínimos dos comandos direcionais e PARAR (>= 44px)
    const controls = page.locator('[data-cmd], #stop');
    const count = await controls.count();
    expect(count).toBe(5);
    for (let i = 0; i < count; i++) {
      const box = await controls.nth(i).boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
      expect(box!.width).toBeGreaterThanOrEqual(44);
    }
  });
}
