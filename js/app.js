/* Céu — aplicação
 * Busca de cidade (geocodificação Open-Meteo), previsão (Open-Meteo),
 * cidades salvas, °C/°F, link compartilhável e partículas de chuva/neve.
 */
(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const API = 'https://api.open-meteo.com/v1/forecast';
  const GEO = 'https://geocoding-api.open-meteo.com/v1/search';
  const PADRAO = { nome: 'São Paulo', regiao: 'São Paulo, Brasil', lat: -23.5475, lon: -46.6361 };
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const DIAS_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

  /** Temperatura para exibir, com sinal de menos tipográfico. */
  const gr = (n) => `${n < 0 ? '−' : ''}${Math.abs(n)}°`;
  const ler = (k, padrao) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? padrao; } catch { return padrao; } };
  const gravar = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* modo privado */ } };

  const est = {
    local: null,
    dados: null,
    unidade: ler('ceu:unidade', 'c') === 'f' ? 'f' : 'c',
    favoritas: (ler('ceu:favoritas', []) || []).filter((f) => f && Number.isFinite(f.lat) && Number.isFinite(f.lon)).slice(0, 6),
  };
  let controle = null;

  /* ---------------- local inicial: link > última > padrão ---------------- */
  function localInicial() {
    const p = new URLSearchParams(location.search);
    const lat = Number(p.get('lat')); const lon = Number(p.get('lon'));
    if (p.has('lat') && Math.abs(lat) <= 90 && Math.abs(lon) <= 180) {
      return { nome: (p.get('nome') || 'Local').slice(0, 80), regiao: (p.get('regiao') || '').slice(0, 120), lat, lon };
    }
    const u = ler('ceu:ultima', null);
    return u && Number.isFinite(u.lat) ? u : PADRAO;
  }

  /* ---------------- previsão ---------------- */
  async function carregar(local) {
    est.local = local;
    // A posição do aparelho nunca vai para o armazenamento do navegador:
    // só cidades escolhidas na busca (coordenadas de lugares públicos).
    if (!local.gps) gravar('ceu:ultima', local);
    const url = new URL(location.href);
    url.search = new URLSearchParams({ lat: local.lat.toFixed(4), lon: local.lon.toFixed(4), nome: local.nome, regiao: local.regiao || '' }).toString();
    history.replaceState(null, '', url);
    document.body.classList.add('carregando');
    $('[data-erro]').hidden = true;
    renderCabecalho();

    if (controle) controle.abort();
    controle = new AbortController();
    const q = new URLSearchParams({
      latitude: local.lat, longitude: local.lon, timezone: 'auto', forecast_days: 8,
      current: 'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,cloud_cover,wind_speed_10m,wind_direction_10m,wind_gusts_10m,pressure_msl',
      hourly: 'temperature_2m,precipitation_probability,weather_code,is_day',
      daily: 'weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_probability_max,precipitation_sum,uv_index_max,daylight_duration',
    });
    try {
      const r = await fetch(`${API}?${q}`, { signal: controle.signal });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      if (!j.current || !j.daily || !j.hourly) throw new Error('resposta incompleta');
      est.dados = j;
      render();
    } catch (e) {
      if (e.name === 'AbortError') return;
      mostrarErro(navigator.onLine === false
        ? 'Sem internet. Confira a conexão e tente de novo.'
        : 'Não deu para buscar a previsão agora. O serviço pode estar fora do ar por alguns instantes.');
    } finally {
      document.body.classList.remove('carregando');
    }
  }

  function mostrarErro(texto) {
    $('[data-erro-texto]').textContent = texto;
    $('[data-erro]').hidden = false;
  }
  $('[data-tentar]').addEventListener('click', () => carregar(est.local));

  /* ---------------- render ---------------- */
  function renderCabecalho() {
    $('[data-cidade]').textContent = est.local.nome;
    $('[data-regiao]').textContent = est.local.regiao || `${est.local.lat.toFixed(2)}, ${est.local.lon.toFixed(2)}`;
    document.title = `${est.local.nome} · Céu`;
    const fav = est.favoritas.some((f) => mesmoLugar(f, est.local));
    const b = $('[data-favoritar]');
    b.hidden = !!est.local.gps; // a posição do aparelho não pode ser salva
    b.setAttribute('aria-pressed', String(fav));
    b.setAttribute('aria-label', fav ? `Tirar ${est.local.nome} das cidades salvas` : `Salvar ${est.local.nome}`);
  }

  function render() {
    const d = est.dados;
    const u = est.unidade;
    const c = d.current;
    const agoraMs = CEU.ms(c.time);
    const hojeIso = c.time.slice(0, 10);
    const iHoje = Math.max(0, d.daily.time.indexOf(hojeIso));

    renderCabecalho();

    // hora local e diferença de fuso
    const dataLocal = new Date(agoraMs);
    const dif = Math.round((d.utc_offset_seconds / 3600) + new Date().getTimezoneOffset() / 60);
    const difTxt = dif === 0 ? '' : ` · ${Math.abs(dif)} h ${dif > 0 ? 'a mais' : 'a menos'} que aqui`;
    $('[data-hora]').textContent = `${DIAS_LONGOS[dataLocal.getUTCDay()]}, ${CEU.hhmm(c.time)} no horário local${difTxt}`;

    // agora
    $('[data-temp]').textContent = `${gr(CEU.temp(c.temperature_2m, u))}`;
    $('[data-icone-agora]').innerHTML = CEU.icone(c.weather_code, !!c.is_day);
    $('[data-condicao]').textContent = CEU.descricao(c.weather_code);
    $('[data-extremos]').textContent = `Sensação de ${gr(CEU.temp(c.apparent_temperature, u))} · máx. ${gr(CEU.temp(d.daily.temperature_2m_max[iHoje], u))} · mín. ${gr(CEU.temp(d.daily.temperature_2m_min[iHoje], u))}`;

    // céu
    const nascer = CEU.ms(d.daily.sunrise[iHoje]);
    const por = CEU.ms(d.daily.sunset[iHoje]);
    const ceu = CEU.corDoCeu({ minDoNascer: (nascer - agoraMs) / 60000, minDoPor: (por - agoraMs) / 60000, nuvens: c.cloud_cover, codigo: c.weather_code });
    const raiz = document.documentElement.style;
    ceu.cores.forEach((cor, i) => raiz.setProperty(`--c${i + 1}`, cor));
    document.body.classList.toggle('texto-escuro', !ceu.textoClaro);
    document.body.classList.toggle('noite', !ceu.dia);
    $('meta[name="theme-color"]').setAttribute('content', ceu.cores[0]);

    renderSol(agoraMs, iHoje);
    renderHoras(agoraMs);
    renderDias(iHoje, c);
    renderDetalhes(c, iHoje);
    particulas.definir(c.weather_code);
    $('[data-atualizado]').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`;
  }

  /* arco do sol */
  function renderSol(agora, i) {
    const d = est.dados.daily;
    const nascer = CEU.ms(d.sunrise[i]); const por = CEU.ms(d.sunset[i]);
    const ehDia = agora >= nascer && agora <= por;
    let frac;
    if (ehDia) frac = (agora - nascer) / (por - nascer);
    else {
      // À noite a lua percorre o arco entre o pôr de ontem/hoje e o próximo nascer.
      const ini = agora > por ? por : CEU.ms(d.sunset[Math.max(0, i - 1)]) || por - 86400000;
      const fim = agora > por ? CEU.ms(d.sunrise[i + 1] || d.sunrise[i]) + (d.sunrise[i + 1] ? 0 : 86400000) : nascer;
      frac = (agora - ini) / (fim - ini);
    }
    frac = Math.max(0, Math.min(1, frac));
    const a = Math.PI * (1 - frac);
    const x = 160 + 140 * Math.cos(a); const y = 160 - 140 * Math.sin(a);
    const astro = $('[data-sol-astro]');
    astro.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    $('[data-sol]').classList.toggle('is-noite', !ehDia);
    const perc = $('[data-sol-percorrido]');
    perc.style.strokeDashoffset = String(1 - frac);
    $('[data-nascer]').textContent = CEU.hhmm(d.sunrise[i]);
    $('[data-por]').textContent = CEU.hhmm(d.sunset[i]);
    const luz = d.daylight_duration ? d.daylight_duration[i] : (por - nascer) / 1000;
    const h = Math.floor(luz / 3600); const m = Math.round((luz % 3600) / 60);
    $('[data-luz]').textContent = ehDia ? `${h} h ${m} min de luz` : (agora > por ? 'Sol já se pôs' : 'Antes do nascer do sol');
    $('[data-sol]').setAttribute('aria-label', `Sol nasce às ${CEU.hhmm(d.sunrise[i])} e se põe às ${CEU.hhmm(d.sunset[i])}. ${h} horas e ${m} minutos de luz.`);
  }

  /* hora a hora */
  function renderHoras(agora) {
    const h = est.dados.hourly;
    const u = est.unidade;
    const horaAtual = agora - (agora % 3600000);
    let ini = h.time.findIndex((t) => CEU.ms(t) >= horaAtual);
    if (ini < 0) ini = 0;
    const idx = Array.from({ length: 25 }, (_, k) => ini + k).filter((k) => k < h.time.length);
    // A primeira coluna é "agora": usa a leitura atual, não a da hora cheia.
    const cur = est.dados.current;
    const temps = idx.map((k, n) => CEU.temp(n === 0 ? cur.temperature_2m : h.temperature_2m[k], u));
    const codigo = (k, n) => (n === 0 ? cur.weather_code : h.weather_code[k]);
    const hoje = cur.time.slice(0, 10);
    const quando = (k) => `${h.time[k].slice(0, 10) === hoje ? '' : 'amanhã '}às ${h.time[k].slice(11, 13)}h`;
    const min = Math.min(...temps); const max = Math.max(...temps);
    const L = 68; const AL = 64;
    const y = (t) => 10 + (1 - (t - min) / (max - min || 1)) * (AL - 20);
    const pontos = temps.map((t, k) => [k * L + L / 2, y(t)]);
    let caminho = `M${pontos[0][0]} ${pontos[0][1].toFixed(1)}`;
    for (let k = 1; k < pontos.length; k++) {
      const [x0, y0] = pontos[k - 1]; const [x1, y1] = pontos[k];
      const cx = (x0 + x1) / 2;
      caminho += ` C${cx} ${y0.toFixed(1)} ${cx} ${y1.toFixed(1)} ${x1} ${y1.toFixed(1)}`;
    }
    const trilho = $('[data-horas]');
    trilho.style.setProperty('--n', idx.length);
    const svg = `<svg class="horas__curva" viewBox="0 0 ${idx.length * L} ${AL}" preserveAspectRatio="none" aria-hidden="true"><path d="${caminho}"/>${pontos.map(([px, py]) => `<circle cx="${px}" cy="${py.toFixed(1)}" r="3"/>`).join('')}</svg>`;
    const colunas = idx.map((k, n) => {
      const prob = h.precipitation_probability[k] ?? 0;
      const rotulo = n === 0 ? 'Agora' : `${h.time[k].slice(11, 13)}h`;
      const meiaNoite = n > 0 && h.time[k].slice(11, 13) === '00';
      return `<div class="hora${meiaNoite ? ' hora--dia' : ''}" role="listitem" aria-label="${rotulo}: ${temps[n]} graus, ${CEU.descricao(codigo(k, n))}${prob >= 10 ? `, ${prob}% de chance de chuva` : ''}">
        <span class="hora__temp" data-y="${(y(temps[n]) / AL * 100).toFixed(1)}">${gr(temps[n])}</span>
        ${CEU.icone(codigo(k, n), n === 0 ? !!cur.is_day : !!h.is_day[k])}
        <span class="hora__prob${prob >= 10 ? '' : ' is-zero'}"><i data-p="${prob}"></i>${prob >= 10 ? `${prob}%` : ''}</span>
        <span class="hora__rot">${meiaNoite ? DIAS[new Date(CEU.ms(h.time[k])).getUTCDay()] : rotulo}</span>
      </div>`;
    }).join('');
    trilho.innerHTML = `${svg}<div class="horas__colunas" role="list">${colunas}</div>`;
    // CSP sem unsafe-inline: estilos dinâmicos entram pelo CSSOM, nunca por atributo style.
    $$('[data-y]', trilho).forEach((e) => e.style.setProperty('--y', e.dataset.y));
    $$('[data-p]', trilho).forEach((e) => e.style.setProperty('--p', `${e.dataset.p}%`));

    // resumo em uma frase
    const probs = idx.map((k) => h.precipitation_probability[k] ?? 0);
    const iChuva = probs.findIndex((p) => p >= 50);
    const iMax = temps.indexOf(max);
    let frase;
    if (iChuva === 0) frase = 'Chance alta de chuva agora.';
    else if (iChuva > 0) frase = `Chuva provável ${quando(idx[iChuva]).replace('às', 'a partir das')}.`;
    else if (Math.max(...probs) >= 25) frase = 'Pode chover em algum momento, mas a chance é baixa.';
    else frase = 'Sem chuva prevista.';
    if (iMax > 0) frase += ` Chega a ${gr(max)} ${quando(idx[iMax])}.`;
    $('[data-resumo-horas]').textContent = frase;
  }

  /* 7 dias */
  function renderDias(iHoje, c) {
    const d = est.dados.daily;
    const u = est.unidade;
    const idx = Array.from({ length: 7 }, (_, k) => iHoje + k).filter((k) => k < d.time.length);
    const mins = idx.map((k) => CEU.temp(d.temperature_2m_min[k], u));
    const maxs = idx.map((k) => CEU.temp(d.temperature_2m_max[k], u));
    const lo = Math.min(...mins); const hi = Math.max(...maxs);
    const pos = (t) => ((t - lo) / (hi - lo || 1)) * 100;
    const agora = CEU.temp(c.temperature_2m, u);
    $('[data-dias]').innerHTML = idx.map((k, n) => {
      const data = new Date(CEU.ms(d.time[k]));
      const nome = n === 0 ? 'Hoje' : n === 1 ? 'Amanhã' : DIAS[data.getUTCDay()];
      const prob = d.precipitation_probability_max[k] ?? 0;
      const ponto = n === 0 ? `<i class="faixa__agora" data-x="${Math.max(0, Math.min(100, pos(agora))).toFixed(1)}"></i>` : '';
      return `<li class="dia" aria-label="${nome}: ${CEU.descricao(d.weather_code[k])}, mínima ${gr(mins[n])}, máxima ${gr(maxs[n])}${prob >= 20 ? `, ${prob}% de chance de chuva` : ''}">
        <span class="dia__nome">${nome}</span>
        <span class="dia__icone">${CEU.icone(d.weather_code[k], true)}</span>
        <span class="dia__prob">${prob >= 20 ? `${prob}%` : ''}</span>
        <span class="dia__min">${gr(mins[n])}</span>
        <span class="faixa" data-de="${pos(mins[n]).toFixed(1)}" data-ate="${pos(maxs[n]).toFixed(1)}"><b></b>${ponto}</span>
        <span class="dia__max">${gr(maxs[n])}</span>
      </li>`;
    }).join('');
    const lista = $('[data-dias]');
    $$('.faixa', lista).forEach((e) => { e.style.setProperty('--de', `${e.dataset.de}%`); e.style.setProperty('--ate', `${e.dataset.ate}%`); });
    $$('[data-x]', lista).forEach((e) => e.style.setProperty('--x', `${e.dataset.x}%`));
    // a cor da faixa é a da semana inteira: frio azul, calor laranja
    lista.style.setProperty('--frio', corTemp(est.unidade === 'f' ? (lo - 32) * 5 / 9 : lo));
    lista.style.setProperty('--quente', corTemp(est.unidade === 'f' ? (hi - 32) * 5 / 9 : hi));
  }
  function corTemp(c) {
    const stops = [[-5, [120, 170, 255]], [10, [110, 210, 230]], [20, [150, 225, 140]], [27, [255, 205, 90]], [34, [255, 120, 70]]];
    let a = stops[0]; let b = stops[stops.length - 1];
    for (let i = 0; i < stops.length - 1; i++) if (c >= stops[i][0] && c <= stops[i + 1][0]) { a = stops[i]; b = stops[i + 1]; break; }
    if (c < stops[0][0]) b = a;
    if (c > b[0]) a = b;
    const t = b[0] === a[0] ? 0 : (c - a[0]) / (b[0] - a[0]);
    return `rgb(${a[1].map((v, i) => Math.round(v + (b[1][i] - v) * t)).join(',')})`;
  }

  /* detalhes */
  function renderDetalhes(c, i) {
    const d = est.dados.daily;
    const u = est.unidade;
    const uv = d.uv_index_max[i] ?? 0;
    const itens = [
      ['Sensação térmica', `${gr(CEU.temp(c.apparent_temperature, u))}`, Math.abs(c.apparent_temperature - c.temperature_2m) < 1.5 ? 'Igual à temperatura do ar.' : (c.apparent_temperature > c.temperature_2m ? 'Parece mais quente por causa da umidade.' : 'Parece mais frio por causa do vento.')],
      ['Umidade', `${c.relative_humidity_2m}%`, c.relative_humidity_2m < 30 ? 'Ar seco. Beba água.' : c.relative_humidity_2m > 80 ? 'Ar bem úmido.' : 'Confortável.'],
      ['Vento', CEU.vento(c.wind_speed_10m, u), `Vem do ${CEU.rumoLongo(c.wind_direction_10m)}, rajadas de ${CEU.vento(c.wind_gusts_10m, u)}.`, c.wind_direction_10m],
      ['Chuva hoje', `${(d.precipitation_sum[i] ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mm`, `Chance máxima de ${d.precipitation_probability_max[i] ?? 0}%.`],
      ['Índice UV máximo', `${Math.round(uv)}`, `${CEU.nivelUv(uv)}.${uv >= 6 ? ' Use protetor solar.' : ''}`],
      ['Nuvens', `${c.cloud_cover}%`, `Pressão de ${Math.round(c.pressure_msl)} hPa.`],
    ];
    const dl = $('[data-detalhes]');
    dl.replaceChildren(...itens.map(([rot, valor, nota, graus]) => {
      const div = document.createElement('div');
      div.className = 'det';
      div.innerHTML = '<dt></dt><dd><span class="det__valor"></span><span class="det__nota"></span></dd>';
      $('dt', div).textContent = rot;
      $('.det__valor', div).textContent = valor;
      $('.det__nota', div).textContent = nota;
      if (graus !== undefined) {
        const bussola = document.createElement('span');
        bussola.className = 'bussola';
        bussola.setAttribute('aria-hidden', 'true');
        // a seta aponta para onde o vento vai
        bussola.innerHTML = `<svg viewBox="0 0 40 40"><circle cx="20" cy="20" r="17"/><text x="20" y="9" text-anchor="middle">N</text><g transform="rotate(${(graus + 180) % 360} 20 20)"><path d="M20 9l4.5 13H15.5z"/><line x1="20" y1="22" x2="20" y2="31"/></g></svg>`;
        $('dd', div).prepend(bussola);
      }
      return div;
    }));
  }

  /* ---------------- unidade ---------------- */
  $$('[data-unidade]').forEach((b) => {
    b.setAttribute('aria-checked', String(b.dataset.unidade === est.unidade));
    b.addEventListener('click', () => {
      est.unidade = b.dataset.unidade;
      gravar('ceu:unidade', est.unidade);
      $$('[data-unidade]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      if (est.dados) render();
      renderFavoritas();
    });
  });

  /* ---------------- busca ---------------- */
  const input = $('#busca-input');
  const lista = $('#busca-lista');
  const status = $('[data-busca-status]');
  let resultados = []; let ativo = -1; let atrasoBusca; let controleBusca;

  function fecharLista() { lista.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); ativo = -1; }
  function marcar(i) {
    ativo = i;
    $$('[role="option"]', lista).forEach((o, k) => o.setAttribute('aria-selected', String(k === i)));
    if (i >= 0) input.setAttribute('aria-activedescendant', `op-${i}`); else input.removeAttribute('aria-activedescendant');
  }
  function escolher(i) {
    const r = resultados[i];
    if (!r) return;
    fecharLista();
    input.value = '';
    input.blur();
    carregar(r);
  }

  async function buscar(q) {
    if (controleBusca) controleBusca.abort();
    controleBusca = new AbortController();
    try {
      const r = await fetch(`${GEO}?${new URLSearchParams({ name: q, count: 7, language: 'pt', format: 'json' })}`, { signal: controleBusca.signal });
      const j = await r.json();
      resultados = (j.results || []).map((x) => ({
        nome: x.name,
        regiao: [x.admin1, x.country].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).join(', '),
        lat: x.latitude, lon: x.longitude,
      }));
      lista.innerHTML = '';
      if (!resultados.length) {
        lista.innerHTML = '<li class="busca__vazia" role="presentation">Nenhuma cidade com esse nome.</li>';
        status.textContent = 'Nenhuma cidade encontrada.';
      } else {
        resultados.forEach((x, i) => {
          const li = document.createElement('li');
          li.id = `op-${i}`;
          li.setAttribute('role', 'option');
          li.setAttribute('aria-selected', 'false');
          li.innerHTML = '<b></b><span></span>';
          $('b', li).textContent = x.nome;
          $('span', li).textContent = x.regiao;
          li.addEventListener('pointerdown', (e) => { e.preventDefault(); escolher(i); });
          lista.append(li);
        });
        status.textContent = `${resultados.length} ${resultados.length === 1 ? 'cidade encontrada' : 'cidades encontradas'}. Use as setas para escolher.`;
      }
      lista.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      marcar(-1);
    } catch (e) {
      if (e.name !== 'AbortError') {
        lista.innerHTML = '<li class="busca__vazia" role="presentation">Não deu para buscar agora. Tente de novo.</li>';
        lista.hidden = false;
      }
    }
  }

  input.addEventListener('input', () => {
    clearTimeout(atrasoBusca);
    const q = input.value.trim();
    if (q.length < 2) { fecharLista(); return; }
    atrasoBusca = setTimeout(() => buscar(q), 260);
  });
  input.addEventListener('keydown', (e) => {
    const n = resultados.length;
    if (e.key === 'ArrowDown' && n) { e.preventDefault(); if (lista.hidden) { lista.hidden = false; input.setAttribute('aria-expanded', 'true'); } marcar((ativo + 1) % n); }
    else if (e.key === 'ArrowUp' && n) { e.preventDefault(); marcar((ativo - 1 + n) % n); }
    else if (e.key === 'Enter') { e.preventDefault(); if (!lista.hidden && n) escolher(ativo >= 0 ? ativo : 0); }
    else if (e.key === 'Escape') { if (!lista.hidden) { e.preventDefault(); fecharLista(); } else { input.value = ''; } }
  });
  input.addEventListener('blur', () => setTimeout(fecharLista, 120));

  /* ---------------- localização ---------------- */
  $('[data-local]').addEventListener('click', () => {
    if (!navigator.geolocation) { mostrarErro('Este navegador não informa a localização. Busque a cidade pelo nome.'); return; }
    const b = $('[data-local]');
    b.classList.add('is-buscando');
    navigator.geolocation.getCurrentPosition((p) => {
      b.classList.remove('is-buscando');
      // Duas casas decimais (cerca de 1 km) bastam para a previsão e não expõem
      // a posição exata no link compartilhável.
      const aprox = (g) => Math.round(g * 100) / 100;
      carregar({ nome: 'Minha localização', regiao: 'Posição aproximada (cerca de 1 km)', lat: aprox(p.coords.latitude), lon: aprox(p.coords.longitude), gps: true });
    }, (err) => {
      b.classList.remove('is-buscando');
      mostrarErro(err.code === 1 ? 'A permissão de localização foi negada. Você pode buscar a cidade pelo nome.' : 'Não deu para descobrir sua localização. Busque a cidade pelo nome.');
    }, { timeout: 10000, maximumAge: 600000 });
  });

  /* ---------------- cidades salvas ---------------- */
  const mesmoLugar = (a, b) => Math.abs(a.lat - b.lat) < 0.01 && Math.abs(a.lon - b.lon) < 0.01;
  $('[data-favoritar]').addEventListener('click', () => {
    const i = est.favoritas.findIndex((f) => mesmoLugar(f, est.local));
    if (i >= 0) est.favoritas.splice(i, 1);
    else {
      if (est.favoritas.length >= 6) est.favoritas.shift();
      est.favoritas.push({ ...est.local });
    }
    gravar('ceu:favoritas', est.favoritas);
    renderCabecalho();
    renderFavoritas(true);
  });

  let tempsFavoritas = new Map();
  async function renderFavoritas(buscarTemps = false) {
    const nav = $('[data-favoritas]');
    nav.hidden = est.favoritas.length === 0;
    if (buscarTemps && est.favoritas.length) {
      try {
        const q = new URLSearchParams({ latitude: est.favoritas.map((f) => f.lat).join(','), longitude: est.favoritas.map((f) => f.lon).join(','), current: 'temperature_2m,weather_code,is_day', timezone: 'auto' });
        const r = await fetch(`${API}?${q}`);
        const j = await r.json();
        const arr = Array.isArray(j) ? j : [j];
        tempsFavoritas = new Map(est.favoritas.map((f, i) => [`${f.lat},${f.lon}`, arr[i]?.current]));
      } catch { /* sem temperaturas: os botões funcionam do mesmo jeito */ }
    }
    nav.replaceChildren(...est.favoritas.map((f) => {
      const wrap = document.createElement('span');
      wrap.className = 'fav';
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fav__ir';
      const cur = tempsFavoritas.get(`${f.lat},${f.lon}`);
      b.innerHTML = `${cur ? CEU.icone(cur.weather_code, !!cur.is_day) : ''}<span></span>${cur ? `<b>${gr(CEU.temp(cur.temperature_2m, est.unidade))}</b>` : ''}`;
      $('span', b).textContent = f.nome;
      if (est.local && mesmoLugar(f, est.local)) b.setAttribute('aria-current', 'true');
      b.addEventListener('click', () => carregar(f));
      const x = document.createElement('button');
      x.type = 'button';
      x.className = 'fav__tirar';
      x.setAttribute('aria-label', `Tirar ${f.nome} das cidades salvas`);
      x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg>';
      x.addEventListener('click', () => {
        est.favoritas = est.favoritas.filter((g) => g !== f);
        gravar('ceu:favoritas', est.favoritas);
        renderCabecalho();
        renderFavoritas();
      });
      wrap.append(b, x);
      return wrap;
    }));
  }

  /* ---------------- partículas: chuva e neve ---------------- */
  const particulas = (() => {
    const cv = $('[data-particulas]');
    const ctx = cv.getContext('2d');
    let gotas = []; let tipo = null; let raf = 0; let w = 0; let h = 0; const dpr = Math.min(2, window.devicePixelRatio || 1);
    const ajustar = () => { w = innerWidth; h = innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const criar = (n) => Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, v: tipo === 'neve' ? .6 + Math.random() * 1.2 : 9 + Math.random() * 8, r: tipo === 'neve' ? 1.2 + Math.random() * 2.4 : 10 + Math.random() * 14, f: Math.random() * Math.PI * 2 }));
    function quadro() {
      ctx.clearRect(0, 0, w, h);
      if (tipo === 'neve') {
        ctx.fillStyle = 'rgba(255,255,255,.85)';
        gotas.forEach((g) => {
          g.y += g.v; g.f += .02; g.x += Math.sin(g.f) * .6;
          if (g.y > h + 5) { g.y = -5; g.x = Math.random() * w; }
          ctx.beginPath(); ctx.arc(g.x, g.y, g.r, 0, Math.PI * 2); ctx.fill();
        });
      } else {
        ctx.strokeStyle = 'rgba(210,230,255,.38)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        gotas.forEach((g) => {
          g.y += g.v; g.x -= g.v * .18;
          if (g.y > h) { g.y = -g.r; g.x = Math.random() * (w + 100); }
          ctx.moveTo(g.x, g.y); ctx.lineTo(g.x + g.r * .18, g.y - g.r);
        });
        ctx.stroke();
      }
      raf = requestAnimationFrame(quadro);
    }
    function parar() { cancelAnimationFrame(raf); raf = 0; ctx.clearRect(0, 0, w, h); }
    addEventListener('resize', () => { ajustar(); if (tipo) gotas = criar(gotas.length); });
    document.addEventListener('visibilitychange', () => { if (document.hidden) { cancelAnimationFrame(raf); raf = 0; } else if (tipo && !raf) quadro(); });
    ajustar();
    return {
      definir(codigo) {
        const t = CEU.tipo(codigo);
        const n = CEU.intensidade(codigo);
        const novo = (t === 'neve') ? 'neve' : (['chuva', 'garoa', 'temporal'].includes(t) ? 'chuva' : null);
        if (reduz || !novo || !n) { tipo = null; parar(); return; }
        tipo = novo;
        gotas = criar(novo === 'neve' ? [0, 50, 100, 160][n] : [0, 70, 150, 260][n]);
        if (!raf) quadro();
      },
    };
  })();

  /* ---------------- atualização periódica ---------------- */
  setInterval(() => { if (!document.hidden && est.local) carregar(est.local); }, 15 * 60 * 1000);

  /* ---------------- início ---------------- */
  renderFavoritas(true);
  carregar(localInicial());
})();
