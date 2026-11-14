import { test, expect } from '@playwright/test';

test.use({ reducedMotion: 'reduce' });

/* ------------------------------------------------------------------ */
/* Respostas fixas da Open-Meteo: os testes não dependem da internet  */
/* nem do tempo que está fazendo lá fora.                              */
/* ------------------------------------------------------------------ */
const pad = (n) => String(n).padStart(2, '0');
function somarDias(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(a, m - 1, d + n));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

function previsao({ dia = '2026-11-14', hora = '15:00', codigo = 2, temp = 24, nuvens = 40 } = {}) {
  const dias = Array.from({ length: 8 }, (_, i) => somarDias(dia, i));
  const horas = dias.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${pad(h)}:00`));
  const h = Number(hora.slice(0, 2));
  return {
    utc_offset_seconds: -10800,
    current: {
      time: `${dia}T${hora}`, temperature_2m: temp, relative_humidity_2m: 71, apparent_temperature: temp + 1,
      is_day: h >= 6 && h < 18 ? 1 : 0, precipitation: 0, weather_code: codigo, cloud_cover: nuvens,
      wind_speed_10m: 11, wind_direction_10m: 135, wind_gusts_10m: 31, pressure_msl: 1013,
    },
    hourly: {
      time: horas,
      temperature_2m: horas.map((t) => 21 + 5 * Math.sin(((Number(t.slice(11, 13)) - 9) / 24) * Math.PI * 2)),
      precipitation_probability: horas.map((t, i) => (i % 24 > 12 && i % 24 < 17 ? 60 : 5)),
      weather_code: horas.map((t, i) => (i % 24 > 12 && i % 24 < 17 ? 61 : 2)),
      is_day: horas.map((t) => (Number(t.slice(11, 13)) >= 6 && Number(t.slice(11, 13)) < 18 ? 1 : 0)),
    },
    daily: {
      time: dias,
      weather_code: dias.map((_, i) => [2, 61, 3, 80, 1, 0, 2, 3][i]),
      temperature_2m_max: dias.map((_, i) => 26 + (i % 3)),
      temperature_2m_min: dias.map((_, i) => 16 + (i % 2)),
      sunrise: dias.map((d) => `${d}T05:13`),
      sunset: dias.map((d) => `${d}T18:28`),
      precipitation_probability_max: dias.map((_, i) => [10, 90, 20, 70, 5, 0, 15, 30][i]),
      precipitation_sum: dias.map((_, i) => [0, 12.4, 0.2, 6, 0, 0, 0, 1][i]),
      uv_index_max: dias.map(() => 9.1),
      daylight_duration: dias.map(() => 47640),
    },
  };
}

async function simularApi(page, opcoes = {}) {
  const estado = { falhar: false, ...opcoes };
  await page.route('https://api.open-meteo.com/v1/forecast**', (route) => {
    if (estado.falhar) return route.abort();
    const url = new URL(route.request().url());
    const lats = url.searchParams.get('latitude').split(',');
    if (lats.length > 1 || !url.searchParams.get('hourly')) {
      // Pedido das cidades salvas: várias coordenadas de uma vez.
      const itens = lats.map(() => ({ current: { temperature_2m: 20, weather_code: 1, is_day: 1 } }));
      return route.fulfill({ json: itens.length > 1 ? itens : itens[0] });
    }
    return route.fulfill({ json: previsao(estado.previsao) });
  });
  await page.route('https://geocoding-api.open-meteo.com/**', (route) => {
    const nome = new URL(route.request().url()).searchParams.get('name').toLowerCase();
    const results = nome.startsWith('rec')
      ? [{ name: 'Recife', admin1: 'Pernambuco', country: 'Brasil', latitude: -8.0539, longitude: -34.8811 },
        { name: 'Recreio', admin1: 'Minas Gerais', country: 'Brasil', latitude: -21.5253, longitude: -42.4697 }]
      : undefined;
    route.fulfill({ json: results ? { results } : {} });
  });
  return estado;
}

function vigiarErros(page) {
  const erros = [];
  page.on('console', (m) => { if (m.type() === 'error') erros.push(m.text()); });
  page.on('pageerror', (e) => erros.push(e.message));
  return erros;
}

test.describe('Céu', () => {
  test('abre com São Paulo, sem erros e sem rolagem lateral', async ({ page }) => {
    const erros = vigiarErros(page);
    await simularApi(page);
    await page.goto('/');
    await expect(page.locator('[data-cidade]')).toHaveText('São Paulo');
    await expect(page.locator('[data-temp]')).toHaveText('24°');
    await expect(page.locator('[data-condicao]')).toHaveText('Parcialmente nublado');
    await expect(page.locator('.hora')).toHaveCount(25);
    await expect(page.locator('.dia')).toHaveCount(7);
    // Nos dados simulados chove das 13h às 16h, e a consulta é às 15h.
    await expect(page.locator('[data-resumo-horas]')).toContainText('Chance alta de chuva agora');
    const sobra = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    expect(sobra).toBeLessThanOrEqual(0);
    expect(erros).toEqual([]);
  });

  test('troca para Fahrenheit', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await expect(page.locator('[data-temp]')).toHaveText('24°');
    await page.getByRole('radio', { name: '°F' }).click();
    await expect(page.locator('[data-temp]')).toHaveText('75°');
  });

  test('busca cidade pelo teclado e atualiza o link', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    const busca = page.getByRole('combobox', { name: 'Buscar cidade' });
    await busca.fill('Rec');
    await expect(page.getByRole('option')).toHaveCount(2);
    await busca.press('ArrowDown');
    await expect(page.getByRole('option', { name: /Recife/ })).toHaveAttribute('aria-selected', 'true');
    await busca.press('Enter');
    await expect(page.locator('[data-cidade]')).toHaveText('Recife');
    await expect(page).toHaveURL(/nome=Recife/);
  });

  test('cidade sem resultado avisa', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    await page.getByRole('combobox', { name: 'Buscar cidade' }).fill('Xyzw');
    await expect(page.locator('.busca__vazia')).toHaveText('Nenhuma cidade com esse nome.');
  });

  test('salva a cidade com a temperatura atual', async ({ page }) => {
    await simularApi(page);
    await page.goto('/');
    const estrela = page.getByRole('button', { name: 'Salvar São Paulo' });
    await estrela.click();
    await expect(page.locator('[data-favoritar]')).toHaveAttribute('aria-pressed', 'true');
    const salvas = page.getByRole('navigation', { name: 'Cidades salvas' });
    await expect(salvas).toContainText('São Paulo');
    await expect(salvas).toContainText('20°');
  });

  test('mostra erro e tenta de novo', async ({ page }) => {
    const api = await simularApi(page, { falhar: true });
    await page.goto('/');
    await expect(page.locator('[data-erro]')).toBeVisible();
    api.falhar = false;
    await page.getByRole('button', { name: 'Tentar de novo' }).click();
    await expect(page.locator('[data-temp]')).toHaveText('24°');
    await expect(page.locator('[data-erro]')).toBeHidden();
  });

  test('minha localização é arredondada e nunca fica gravada', async ({ page, context }) => {
    await simularApi(page);
    await context.grantPermissions(['geolocation']);
    await context.setGeolocation({ latitude: -23.561414, longitude: -46.655881 });
    await page.goto('/');
    await expect(page.locator('[data-cidade]')).toHaveText('São Paulo');
    await page.getByRole('button', { name: 'Usar minha localização' }).click();
    await expect(page.locator('[data-cidade]')).toHaveText('Minha localização');
    await expect(page).toHaveURL(/lat=-23\.5600&lon=-46\.6600/);
    await expect(page.locator('[data-favoritar]')).toBeHidden();
    const guardado = await page.evaluate(() => localStorage.getItem('ceu:ultima'));
    expect(guardado).toContain('São Paulo');
    expect(guardado).not.toContain('-23.56');
  });

  test('à noite o céu escurece e a lua entra no arco', async ({ page }) => {
    await simularApi(page, { previsao: { hora: '22:00', codigo: 0, temp: 19, nuvens: 0 } });
    await page.goto('/');
    await expect(page.locator('body')).toHaveClass(/noite/);
    await expect(page.locator('[data-sol]')).toHaveClass(/is-noite/);
    await expect(page.locator('[data-luz]')).toHaveText('Sol já se pôs');
  });
});
