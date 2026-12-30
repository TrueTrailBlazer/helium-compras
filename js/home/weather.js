// --- Clima (Campo Grande & Sidrolândia - MS) estilo Google ---
import { STORAGE_KEYS, readStorage, writeStorage, readJson, writeJson } from '../core/storage.js';
import { registerOverlay } from '../core/overlays.js';

const CITIES = {
  cg: { name: 'Campo Grande', full: 'Campo Grande, MS', lat: -20.4697, lon: -54.6201 },
  sid: { name: 'Sidrolândia', full: 'Sidrolândia, MS', lat: -20.9319, lon: -54.9614 },
};
const CACHE_TTL_MS = 15 * 60 * 1000;

function mapWmoCode(code) {
  if (code === 0) return { icon: '☀️', text: 'Céu limpo' };
  if (code <= 2) return { icon: '⛅', text: 'Parcialmente nublado' };
  if (code === 3) return { icon: '☁️', text: 'Nublado' };
  if (code <= 48) return { icon: '🌫️', text: 'Neblina' };
  if (code <= 57) return { icon: '🌦️', text: 'Garoa' };
  if (code <= 67) return { icon: '🌧️', text: 'Chuva' };
  if (code <= 77) return { icon: '🌨️', text: 'Neve' };
  if (code <= 82) return { icon: '🌦️', text: 'Pancadas de chuva' };
  if (code >= 95) return { icon: '⛈️', text: 'Tempestade' };
  return { icon: '☁️', text: 'Nublado' };
}

async function fetchWeather(cityKey) {
  const cacheKey = STORAGE_KEYS.weatherCachePrefix + cityKey;
  const cached = readJson(cacheKey, null);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS && cached.data) {
    return cached.data;
  }

  const city = CITIES[cityKey];
  const url =
    `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}` +
    `&current=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,precipitation,weather_code,wind_speed_10m` +
    `&hourly=temperature_2m,apparent_temperature,relative_humidity_2m,precipitation_probability,wind_speed_10m` +
    `&daily=weather_code,temperature_2m_max,temperature_2m_min,apparent_temperature_max,apparent_temperature_min,precipitation_probability_max,precipitation_sum,wind_speed_10m_max,uv_index_max,sunrise,sunset` +
    `&timezone=America%2FCampo_Grande`;

  const res = await fetch(url);
  if (!res.ok) throw new Error('Falha ao buscar clima');
  const data = await res.json();
  writeJson(cacheKey, { ts: Date.now(), data });
  return data;
}

export function initWeather() {
  let activeCity = readStorage(STORAGE_KEYS.weatherCity, 'cg');
  if (!CITIES[activeCity]) activeCity = 'cg';
  let activeMetric = 'temp';
  let selectedDayIndex = 0;
  let currentWeatherData = null;

  const weatherPill = document.getElementById('weather-pill');
  const pillIcon = document.getElementById('pill-icon');
  const pillTemp = document.getElementById('pill-temp');
  const pillCity = document.getElementById('pill-city');

  const weatherBackdrop = document.getElementById('weather-backdrop');
  const weatherClose = document.getElementById('weather-close');
  const cityButtons = document.querySelectorAll('#city-switcher .city-btn');
  const metricTabs = document.querySelectorAll('#weather-tabs .weather-tab');

  function renderWeatherChart(data) {
    const wrap = document.getElementById('weather-chart-wrap');
    let startIdx = 0;

    if (selectedDayIndex === 0) {
      const nowIso = data.current.time.slice(0, 13);
      startIdx = data.hourly.time.findIndex((t) => t.startsWith(nowIso));
      if (startIdx < 0) startIdx = 0;
    } else {
      const dayStr = data.daily.time[selectedDayIndex];
      startIdx = data.hourly.time.findIndex((t) => t.startsWith(`${dayStr}T00:`));
      if (startIdx < 0) startIdx = selectedDayIndex * 24;
    }

    const points = [];
    for (let i = 0; i < 8; i++) {
      const idx = startIdx + i * 3;
      if (idx >= data.hourly.time.length) break;
      const hourLabel = data.hourly.time[idx].slice(11, 16);
      let val = 0;
      if (activeMetric === 'temp') val = Math.round(data.hourly.temperature_2m[idx]);
      if (activeMetric === 'feels') val = Math.round(data.hourly.apparent_temperature[idx]);
      if (activeMetric === 'rain') val = Math.round(data.hourly.precipitation_probability[idx] || 0);
      if (activeMetric === 'humidity') val = Math.round(data.hourly.relative_humidity_2m[idx] || 0);
      if (activeMetric === 'wind') val = Math.round(data.hourly.wind_speed_10m[idx] || 0);
      points.push({ label: hourLabel, val });
    }

    if (points.length === 0) {
      wrap.innerHTML = '';
      return;
    }

    const values = points.map((p) => p.val);
    const minVal = Math.min(...values);
    const maxVal = Math.max(...values);
    const span = Math.max(maxVal - minVal, 4);

    const w = 620;
    const h = 130;
    const padX = 28;
    const topY = 28;
    const botY = 92;

    const coords = points.map((p, i) => {
      const x = padX + (i * (w - padX * 2)) / Math.max(points.length - 1, 1);
      const y = botY - ((p.val - minVal) / span) * (botY - topY);
      return { ...p, x, y };
    });

    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath =
      `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${botY + 8} ` +
      `L ${coords[0].x.toFixed(1)} ${botY + 8} Z`;

    const color =
      activeMetric === 'temp' || activeMetric === 'feels'
        ? '#fbbc04'
        : activeMetric === 'rain' || activeMetric === 'humidity'
          ? '#40bcf4'
          : '#00e054';

    const unitSuffix =
      activeMetric === 'temp' || activeMetric === 'feels'
        ? '°'
        : activeMetric === 'rain' || activeMetric === 'humidity'
          ? '%'
          : '';

    wrap.innerHTML = `
      <svg class="weather-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
        <defs>
          <linearGradient id="wGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="${color}" stop-opacity="0.32" />
            <stop offset="100%" stop-color="${color}" stop-opacity="0.02" />
          </linearGradient>
        </defs>
        <path d="${areaPath}" fill="url(#wGrad)" />
        <path d="${linePath}" fill="none" stroke="${color}" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
        ${coords
          .map(
            (c) => `
            <text x="${c.x}" y="${c.y - 10}" text-anchor="middle" fill="#e6edf3" font-size="12" font-weight="500">${c.val}${unitSuffix}</text>
            <text x="${c.x}" y="${h - 8}" text-anchor="middle" fill="#7d8590" font-size="11">${c.label}</text>
          `
          )
          .join('')}
      </svg>
    `;
  }

  function renderWeatherModal(data) {
    currentWeatherData = data;
    const isToday = selectedDayIndex === 0;
    const cur = data.current;
    const d = data.daily;

    const cond = isToday
      ? mapWmoCode(cur.weather_code)
      : mapWmoCode(d.weather_code[selectedDayIndex]);

    const heroTemp = isToday
      ? Math.round(cur.temperature_2m)
      : Math.round(d.temperature_2m_max[selectedDayIndex]);

    const dayStartIdx = selectedDayIndex * 24;
    const dayHumidity = isToday
      ? cur.relative_humidity_2m
      : Math.round(
          data.hourly.relative_humidity_2m
            .slice(dayStartIdx, dayStartIdx + 24)
            .reduce((a, b) => a + b, 0) / 24
        );

    const rainProb = isToday
      ? (cur.precipitation_probability ?? 0)
      : (d.precipitation_probability_max[selectedDayIndex] ?? 0);

    const windVal = isToday
      ? Math.round(cur.wind_speed_10m)
      : Math.round(d.wind_speed_10m_max[selectedDayIndex]);

    document.getElementById('w-icon').textContent = cond.icon;
    document.getElementById('w-temp').textContent = heroTemp;
    document.getElementById('w-rain').textContent = `Chuva: ${rainProb}%`;
    document.getElementById('w-humidity').textContent = `Umidade${isToday ? '' : ' média'}: ${dayHumidity}%`;
    document.getElementById('w-wind').textContent = `Vento${isToday ? '' : ' máx'}: ${windVal} km/h`;

    if (isToday) {
      const now = new Date();
      const timeStr = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      const dayStr = now.toLocaleDateString('pt-BR', { weekday: 'long' });
      document.getElementById('w-updated').textContent = `${dayStr}, ${timeStr}`;
    } else {
      const dDate = new Date(`${d.time[selectedDayIndex]}T12:00:00`);
      document.getElementById('w-updated').textContent = dDate.toLocaleDateString('pt-BR', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
      });
    }
    document.getElementById('w-cond').textContent = cond.text;

    cityButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.city === activeCity);
    });

    renderWeatherChart(data);

    const daysEl = document.getElementById('weather-days');
    daysEl.innerHTML = '';
    for (let i = 0; i < Math.min(7, d.time.length); i++) {
      const dDate = new Date(`${d.time[i]}T12:00:00`);
      const shortDay = dDate
        .toLocaleDateString('pt-BR', { weekday: 'short' })
        .replace('.', '');
      const dCond = mapWmoCode(d.weather_code[i]);
      const hi = Math.round(d.temperature_2m_max[i]);
      const lo = Math.round(d.temperature_2m_min[i]);

      const card = document.createElement('button');
      card.type = 'button';
      card.className = `weather-day${i === selectedDayIndex ? ' active' : ''}`;
      card.innerHTML = `
        <span class="weather-day-name">${shortDay}.</span>
        <span class="weather-day-icon">${dCond.icon}</span>
        <div class="weather-day-temps">
          <span class="hi">${hi}°</span>
          <span class="lo">${lo}°</span>
        </div>
      `;
      card.addEventListener('click', () => {
        selectedDayIndex = i;
        renderWeatherModal(data);
      });
      daysEl.appendChild(card);
    }

    const detailsEl = document.getElementById('weather-details-grid');
    const feelsText = isToday
      ? `${Math.round(cur.apparent_temperature)}°C`
      : `${Math.round(d.apparent_temperature_min[selectedDayIndex])}° / ${Math.round(d.apparent_temperature_max[selectedDayIndex])}°C`;
    const precipSum = (d.precipitation_sum[selectedDayIndex] ?? 0).toFixed(1);
    const uvMax = Math.round(d.uv_index_max[selectedDayIndex] ?? 0);
    const sunrise = (d.sunrise[selectedDayIndex] || '').slice(11, 16) || '--:--';
    const sunset = (d.sunset[selectedDayIndex] || '').slice(11, 16) || '--:--';

    detailsEl.innerHTML = `
      <div class="weather-detail-item">
        <span class="weather-detail-label">Sensação térmica</span>
        <span class="weather-detail-val">${feelsText}</span>
      </div>
      <div class="weather-detail-item">
        <span class="weather-detail-label">Volume de chuva</span>
        <span class="weather-detail-val">${precipSum} mm</span>
      </div>
      <div class="weather-detail-item">
        <span class="weather-detail-label">Índice UV máx.</span>
        <span class="weather-detail-val">${uvMax}</span>
      </div>
      <div class="weather-detail-item">
        <span class="weather-detail-label">Sol</span>
        <span class="weather-detail-val">${sunrise} – ${sunset}</span>
      </div>
    `;
  }

  async function loadAndSyncWeather(cityKey) {
    pillCity.textContent = CITIES[cityKey].name;
    try {
      const data = await fetchWeather(cityKey);
      const cond = mapWmoCode(data.current.weather_code);
      pillIcon.textContent = cond.icon;
      pillTemp.textContent = `${Math.round(data.current.temperature_2m)}°C`;
      if (weatherBackdrop.classList.contains('open')) {
        renderWeatherModal(data);
      }
    } catch {
      pillTemp.textContent = '--°C';
    }
  }

  weatherPill.addEventListener('click', async () => {
    weatherBackdrop.classList.add('open');
    try {
      const data = await fetchWeather(activeCity);
      renderWeatherModal(data);
    } catch {}
  });

  weatherClose.addEventListener('click', () => {
    weatherBackdrop.classList.remove('open');
  });

  weatherBackdrop.addEventListener('click', (e) => {
    if (e.target === weatherBackdrop) {
      weatherBackdrop.classList.remove('open');
    }
  });

  cityButtons.forEach((btn) => {
    btn.addEventListener('click', async () => {
      activeCity = btn.dataset.city;
      selectedDayIndex = 0;
      writeStorage(STORAGE_KEYS.weatherCity, activeCity);
      await loadAndSyncWeather(activeCity);
    });
  });

  metricTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      activeMetric = tab.dataset.metric;
      metricTabs.forEach((t) => t.classList.toggle('active', t === tab));
      if (currentWeatherData) {
        renderWeatherChart(currentWeatherData);
      }
    });
  });

  registerOverlay(
    () => weatherBackdrop.classList.contains('open'),
    () => weatherBackdrop.classList.remove('open')
  );

  loadAndSyncWeather(activeCity);
}
