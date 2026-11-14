/* Céu — códigos de tempo (WMO), ícones, cor do céu e conversões. */
window.CEU = window.CEU || {};

(() => {
  'use strict';

  /* ---------------- códigos WMO usados pela Open-Meteo ---------------- */
  const CODIGOS = {
    0: ['Céu limpo', 'limpo'], 1: ['Predomínio de sol', 'poucas'], 2: ['Parcialmente nublado', 'poucas'], 3: ['Nublado', 'nublado'],
    45: ['Neblina', 'neblina'], 48: ['Neblina com geada', 'neblina'],
    51: ['Garoa fraca', 'garoa'], 53: ['Garoa', 'garoa'], 55: ['Garoa forte', 'garoa'], 56: ['Garoa congelante', 'garoa'], 57: ['Garoa congelante forte', 'garoa'],
    61: ['Chuva fraca', 'chuva'], 63: ['Chuva', 'chuva'], 65: ['Chuva forte', 'chuva'], 66: ['Chuva congelante', 'chuva'], 67: ['Chuva congelante forte', 'chuva'],
    71: ['Neve fraca', 'neve'], 73: ['Neve', 'neve'], 75: ['Neve forte', 'neve'], 77: ['Grãos de neve', 'neve'],
    80: ['Pancadas de chuva', 'chuva'], 81: ['Pancadas de chuva fortes', 'chuva'], 82: ['Pancadas de chuva violentas', 'chuva'],
    85: ['Pancadas de neve', 'neve'], 86: ['Pancadas de neve fortes', 'neve'],
    95: ['Trovoada', 'temporal'], 96: ['Trovoada com granizo', 'temporal'], 99: ['Trovoada com granizo forte', 'temporal'],
  };
  CEU.descricao = (c) => (CODIGOS[c] || ['Tempo indefinido'])[0];
  CEU.tipo = (c) => (CODIGOS[c] || [null, 'nublado'])[1];
  /** 0 sem precipitação, 1 fraca, 2 moderada, 3 forte. */
  CEU.intensidade = (c) => ({ 51: 1, 53: 1, 55: 2, 56: 1, 57: 2, 61: 1, 63: 2, 65: 3, 66: 2, 67: 3, 71: 1, 73: 2, 75: 3, 77: 1, 80: 2, 81: 3, 82: 3, 85: 2, 86: 3, 95: 3, 96: 3, 99: 3 }[c] || 0);

  /* ---------------- ícones (traço e preenchimento próprios) ---------------- */
  const raios = (cx, cy, r1, r2) => Array.from({ length: 8 }, (_, i) => {
    const a = (i * Math.PI) / 4;
    return `<line x1="${(cx + Math.cos(a) * r1).toFixed(1)}" y1="${(cy + Math.sin(a) * r1).toFixed(1)}" x2="${(cx + Math.cos(a) * r2).toFixed(1)}" y2="${(cy + Math.sin(a) * r2).toFixed(1)}"/>`;
  }).join('');
  const SOL = `<g class="i-sol"><circle cx="24" cy="24" r="8.5"/><g class="i-raios">${raios(24, 24, 13, 18)}</g></g>`;
  const LUA = '<path class="i-lua" d="M29 8.5a15.5 15.5 0 1 0 10.5 26.2A12.5 12.5 0 0 1 29 8.5z"/>';
  const SOL_P = `<g class="i-sol"><circle cx="17" cy="17" r="6.5"/><g class="i-raios">${raios(17, 17, 10, 13.5)}</g></g>`;
  const LUA_P = '<path class="i-lua" d="M20 5.5a11 11 0 1 0 7.5 18.7A9 9 0 0 1 20 5.5z"/>';
  const NUVEM = (cls = 'i-nuvem', dy = 0) => `<path class="${cls}" transform="translate(0 ${dy})" d="M14 37h21.5a7.5 7.5 0 0 0 .4-15A10.5 10.5 0 0 0 15.6 24 6.5 6.5 0 0 0 14 37z"/>`;
  const GOTAS = (n, cls = 'i-gota') => [[17, 40], [24, 41], [31, 40]].slice(0, n).map(([x, y]) => `<line class="${cls}" x1="${x}" y1="${y}" x2="${x - 2}" y2="${y + 5}"/>`).join('');

  CEU.icone = (codigo, dia = true) => {
    const t = CEU.tipo(codigo);
    let s;
    if (t === 'limpo') s = dia ? SOL : LUA;
    else if (t === 'poucas') s = (dia ? SOL_P : LUA_P) + NUVEM('i-nuvem', 2);
    else if (t === 'nublado') s = `<path class="i-nuvem i-nuvem--fundo" d="M24 26h14a6 6 0 0 0 .3-12 8.5 8.5 0 0 0-16.2 1.7"/>${NUVEM()}`;
    else if (t === 'neblina') s = `${NUVEM('i-nuvem', -6)}<g class="i-nevoa"><line x1="10" y1="38" x2="38" y2="38"/><line x1="14" y1="43" x2="34" y2="43"/></g>`;
    else if (t === 'garoa') s = `${NUVEM('i-nuvem', -5)}<g class="i-gota i-gota--garoa">${GOTAS(3)}</g>`;
    else if (t === 'chuva') s = `${NUVEM('i-nuvem i-nuvem--chuva', -5)}<g class="i-gota">${GOTAS(3)}</g>`;
    else if (t === 'neve') s = `${NUVEM('i-nuvem', -5)}<g class="i-neve"><circle cx="17" cy="41" r="1.8"/><circle cx="24" cy="44" r="1.8"/><circle cx="31" cy="41" r="1.8"/></g>`;
    else s = `${NUVEM('i-nuvem i-nuvem--temporal', -5)}<path class="i-raio" d="M25 33l-5 8h4l-2 6 7-9h-4l2-5z"/>`;
    return `<svg viewBox="0 0 48 48" class="ico-tempo" aria-hidden="true">${s}</svg>`;
  };

  /* ---------------- cor do céu ---------------- */
  const P = {
    dia: ['#1C5FCB', '#3F88E3', '#9CCDF7'],
    ouro: ['#2B3C8C', '#C5648A', '#FFB070'],
    noite: ['#050A1C', '#101A3B', '#23305A'],
    cinzaDia: ['#5A697C', '#7F8FA2', '#AEB9C6'],
    cinzaNoite: ['#0D1119', '#1A202B', '#2C3442'],
    chuva: ['#36424F', '#55626F', '#7E8A98'],
    temporal: ['#191C24', '#2E3340', '#4A5060'],
  };
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const paraHex = (rgb) => '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
  const misturar = (a, b, t) => a.map((c, i) => { const x = hex(c); const y = hex(b[i]); return paraHex(x.map((v, k) => v + (y[k] - v) * t)); });
  const luminancia = (h) => {
    const [r, g, b] = hex(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };

  /**
   * minDoNascer / minDoPor: minutos entre agora e o nascer/pôr do sol de hoje (negativo = já passou).
   * nuvens: 0–100. Devolve as três cores do gradiente e se o texto deve ser claro.
   */
  CEU.corDoCeu = ({ minDoNascer, minDoPor, nuvens, codigo }) => {
    const dia = minDoNascer <= 0 && minDoPor >= 0;
    const perto = Math.min(Math.abs(minDoNascer), Math.abs(minDoPor));
    const ouro = Math.max(0, 1 - perto / 50);
    let cores = misturar(dia ? P.dia : P.noite, P.ouro, ouro * (dia ? 0.9 : 0.75));
    const t = CEU.tipo(codigo);
    const c = Math.max(0, Math.min(1, nuvens / 100));
    if (t === 'temporal') cores = misturar(cores, P.temporal, dia ? 0.9 : 0.6);
    else if (t === 'chuva' || t === 'garoa' || t === 'neve') cores = misturar(cores, dia ? P.chuva : P.cinzaNoite, 0.82);
    else if (t === 'neblina') cores = misturar(cores, dia ? P.cinzaDia : P.cinzaNoite, 0.75);
    else cores = misturar(cores, dia ? P.cinzaDia : P.cinzaNoite, c * c * 0.8);
    // Texto escuro só quando o céu do meio da tela é claro.
    const textoClaro = luminancia(cores[1]) < 0.3;
    return { cores, textoClaro, dia };
  };

  /* ---------------- unidades e formatos ---------------- */
  CEU.temp = (c, u) => Math.round(u === 'f' ? c * 9 / 5 + 32 : c);
  CEU.vento = (kmh, u) => (u === 'f' ? `${Math.round(kmh * 0.621371)} mph` : `${Math.round(kmh)} km/h`);
  CEU.rumo = (graus) => ['N', 'NE', 'L', 'SE', 'S', 'SO', 'O', 'NO'][Math.round(((graus % 360) / 45)) % 8];
  CEU.rumoLongo = (graus) => ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste'][Math.round(((graus % 360) / 45)) % 8];
  CEU.nivelUv = (uv) => (uv < 3 ? 'Baixo' : uv < 6 ? 'Moderado' : uv < 8 ? 'Alto' : uv < 11 ? 'Muito alto' : 'Extremo');

  /** "2026-11-14T15:00" (hora local da cidade) → milissegundos tratados como UTC, só para fazer contas. */
  CEU.ms = (iso) => {
    const [d, h = '00:00'] = iso.split('T');
    const [a, m, dd] = d.split('-').map(Number);
    const [hh, mm] = h.split(':').map(Number);
    return Date.UTC(a, m - 1, dd, hh, mm);
  };
  CEU.hhmm = (iso) => iso.slice(11, 16);
})();
