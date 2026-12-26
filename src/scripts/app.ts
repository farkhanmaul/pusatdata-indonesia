import * as echarts from 'echarts/core';
import { LineChart, BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([LineChart, BarChart, GridComponent, TooltipComponent, CanvasRenderer]);

const esc = (s: unknown) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

function colors() {
  const dark = document.documentElement.dataset.theme === 'dark';
  return {
    text: dark ? '#cbd5e1' : '#334155',
    muted: dark ? '#94a3b8' : '#64748b',
    grid: dark ? '#1f2937' : '#e2e8f0',
    blue: dark ? '#60a5fa' : '#2563eb',
    green: dark ? '#34d399' : '#059669',
    amber: dark ? '#fbbf24' : '#d97706',
  };
}

let wbChart: echarts.ECharts | null = null;
let fredChart: echarts.ECharts | null = null;
let lastWbData: { title: string; unit: string; points: Array<{ year: string; value: number }> } | null = null;
let lastFredData: { title: string; unit: string; points: Array<{ date: string; value: number }> } | null = null;

function drawWb() {
  const el = document.getElementById('chart-wb');
  if (!el || !lastWbData) return;
  if (wbChart) wbChart.dispose();
  wbChart = echarts.init(el, undefined, { renderer: 'canvas' });
  const c = colors();
  wbChart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 12, right: 16, top: 20, bottom: 12, containLabel: true },
    xAxis: { type: 'category', data: lastWbData.points.map((p) => p.year), axisLabel: { color: c.muted } },
    yAxis: { type: 'value', name: lastWbData.unit, nameTextStyle: { color: c.muted }, axisLabel: { color: c.muted }, splitLine: { lineStyle: { color: c.grid } } },
    series: [
      {
        name: lastWbData.title,
        type: 'bar',
        barMaxWidth: 28,
        data: lastWbData.points.map((p) => p.value),
        itemStyle: { color: c.blue, borderRadius: [4, 4, 0, 0] },
      },
    ],
  });
}

function drawFred() {
  const el = document.getElementById('chart-fred');
  if (!el || !lastFredData) return;
  if (fredChart) fredChart.dispose();
  fredChart = echarts.init(el, undefined, { renderer: 'canvas' });
  const c = colors();
  fredChart.setOption({
    tooltip: { trigger: 'axis' },
    grid: { left: 12, right: 16, top: 20, bottom: 12, containLabel: true },
    xAxis: { type: 'category', data: lastFredData.points.map((p) => p.date), axisLabel: { color: c.muted } },
    yAxis: { type: 'value', name: lastFredData.unit, nameTextStyle: { color: c.muted }, axisLabel: { color: c.muted }, splitLine: { lineStyle: { color: c.grid } } },
    series: [
      {
        name: lastFredData.title,
        type: 'line',
        smooth: true,
        showSymbol: false,
        data: lastFredData.points.map((p) => p.value),
        lineStyle: { width: 2.5, color: c.green },
        areaStyle: { opacity: 0.12, color: c.green },
      },
    ],
  });
}

async function loadWorldBank(ind: string) {
  const metaEl = document.getElementById('wb-latest');
  if (metaEl) metaEl.textContent = 'Memuat data resmi World Bank...';
  const res = await fetch(`/api/worldbank?indicator=${encodeURIComponent(ind)}`);
  const d = await res.json();
  if (!d.ok) {
    if (metaEl) metaEl.textContent = d.error || 'Gagal memuat World Bank';
    return;
  }
  lastWbData = { title: d.meta.title, unit: d.meta.unit, points: d.points };
  if (metaEl && d.latest) metaEl.textContent = `Terbaru (${d.latest.year}): ${d.latest.value}${d.meta.unit}`;
  drawWb();
}

async function loadFred(series: string) {
  const metaEl = document.getElementById('fred-latest');
  const noteEl = document.getElementById('fred-note');
  if (metaEl) metaEl.textContent = 'Memuat data resmi FRED...';
  const res = await fetch(`/api/fred?series=${encodeURIComponent(series)}`);
  const d = await res.json();
  if (!d.ok) {
    if (metaEl) metaEl.textContent = d.error || 'Gagal memuat FRED';
    return;
  }
  lastFredData = { title: d.meta.title, unit: d.meta.unit, points: d.points };
  if (metaEl && d.latest) metaEl.textContent = `Terbaru (${d.latest.date}): ${d.latest.value} ${d.meta.unit}`;
  if (noteEl) noteEl.textContent = d.meta.note;
  drawFred();
}

async function loadBpsDomains() {
  const sel = document.getElementById('bps-domain') as HTMLSelectElement | null;
  if (!sel) return;
  try {
    const res = await fetch('/api/bps?kind=domains');
    const d = await res.json();
    if (!d.ok || !Array.isArray(d.items)) return;
    const countEl = document.getElementById('bps-domain-count');
    if (countEl) countEl.textContent = `${d.items.length} wilayah resmi BPS`;
    sel.innerHTML = d.items
      .map((x: { domain_id: string; domain_name: string }) => `<option value="${esc(x.domain_id)}">${esc(x.domain_id)} — ${esc(x.domain_name)}</option>`)
      .join('');
  } catch {}
}

async function loadBpsDomainData(domain: string) {
  const indEl = document.getElementById('bps-indicators');
  const brsEl = document.getElementById('bps-press');
  if (indEl) indEl.innerHTML = '<div class="mini-card"><p>Memuat indikator strategis BPS...</p></div>';
  if (brsEl) brsEl.innerHTML = '<li class="list-row"><span>Memuat Berita Resmi Statistik BPS...</span></li>';

  const [indRes, brsRes] = await Promise.all([
    fetch(`/api/bps?kind=indicators&domain=${encodeURIComponent(domain)}`).then((r) => r.json()).catch(() => null),
    fetch(`/api/bps?kind=pressrelease&domain=${encodeURIComponent(domain)}`).then((r) => r.json()).catch(() => null),
  ]);

  if (indEl) {
    const items = indRes?.items || [];
    indEl.innerHTML = items.length
      ? items
          .slice(0, 6)
          .map(
            (x: { title?: string; name?: string; value?: string; unit?: string; data_source?: string }) => `
            <article class="mini-card">
              <h3>${esc(x.title || 'Indikator BPS')}</h3>
              <p>${esc((x.name || '').slice(0, 150))}${x.value ? ` — <strong>${esc(x.value)} ${esc(x.unit || '')}</strong>` : ''}</p>
              <span class="mono muted">${esc(x.data_source || 'BPS RI')}</span>
            </article>`
          )
          .join('')
      : '<div class="mini-card"><p>Belum ada indikator strategis ringkas untuk wilayah ini — cek Berita Resmi Statistik di bawah.</p></div>';
  }

  if (brsEl) {
    const items = brsRes?.items || [];
    brsEl.innerHTML = items.length
      ? items
          .slice(0, 8)
          .map(
            (x: { title?: string; rl_date?: string; subcsa?: string; pdf?: string }) => `
            <li class="list-row">
              <div>
                <strong>${esc(x.title || 'Berita Resmi Statistik')}</strong>
                <div class="mono muted">${esc(x.rl_date || '')}${x.subcsa ? ` · ${esc(x.subcsa)}` : ''}</div>
              </div>
              ${x.pdf ? `<a class="btn" href="${esc(x.pdf)}" target="_blank" rel="noopener noreferrer">PDF BPS ↗</a>` : ''}
            </li>`
          )
          .join('')
      : '<li class="list-row"><span>Belum ada Berita Resmi Statistik tersedia untuk kode wilayah ini.</span></li>';
  }
}

async function loadBmkg() {
  const hero = document.getElementById('bmkg-latest');
  const list = document.getElementById('bmkg-list');
  try {
    const res = await fetch('/api/bmkg');
    const d = await res.json();
    if (!d.ok) throw new Error('BMKG unavailable');
    if (hero && d.latest) {
      const g = d.latest;
      hero.innerHTML = `
        <div class="quake-hero">
          <span class="badge badge-red">Gempa Terbaru BMKG · M ${esc(g.Magnitude)}</span>
          <h3 style="margin:8px 0 4px">${esc(g.Wilayah)}</h3>
          <div class="mono muted">${esc(g.Tanggal)} ${esc(g.Jam)} · Kedalaman ${esc(g.Kedalaman)} · ${esc(g.Coordinates)}</div>
          <p style="margin:6px 0 0;font-size:0.84rem">${esc(g.Potensi || '')}${g.Dirasakan ? ` · Dirasakan: ${esc(g.Dirasakan)}` : ''}</p>
        </div>`;
    }
    if (list && Array.isArray(d.recent)) {
      list.innerHTML = d.recent
        .map(
          (g: { Magnitude: string; Wilayah: string; Tanggal: string; Jam: string; Kedalaman: string }) => `
          <li class="list-row">
            <div><strong>${esc(g.Wilayah)}</strong><div class="mono muted">${esc(g.Tanggal)} ${esc(g.Jam)} · Kedalaman ${esc(g.Kedalaman)}</div></div>
            <span class="badge badge-red">M ${esc(g.Magnitude)}</span>
          </li>`
        )
        .join('');
    }
  } catch {
    if (hero) hero.innerHTML = '<p class="muted">Feed BMKG sedang tidak merespons. Coba muat ulang sebentar lagi.</p>';
  }
}

// Theme
const themeBtn = document.getElementById('theme-btn');
try {
  const t = localStorage.getItem('pd-theme');
  if (t === 'dark' || t === 'light') document.documentElement.dataset.theme = t;
} catch {}
const syncTheme = () => {
  if (themeBtn) themeBtn.textContent = document.documentElement.dataset.theme === 'dark' ? '☀️ Terang' : '🌙 Gelap';
};
syncTheme();
themeBtn?.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  try { localStorage.setItem('pd-theme', next); } catch {}
  syncTheme();
  drawWb();
  drawFred();
});

// Wire controls
document.getElementById('wb-select')?.addEventListener('change', (e) => {
  loadWorldBank((e.target as HTMLSelectElement).value);
});
document.getElementById('fred-select')?.addEventListener('change', (e) => {
  loadFred((e.target as HTMLSelectElement).value);
});
document.getElementById('bps-domain')?.addEventListener('change', (e) => {
  loadBpsDomainData((e.target as HTMLSelectElement).value);
});

window.addEventListener('resize', () => {
  wbChart?.resize();
  fredChart?.resize();
});

// Initial live fetches
loadBpsDomains();
loadBpsDomainData('0000');
loadWorldBank('NY.GDP.MKTP.KD.ZG');
loadFred('FEDFUNDS');
loadBmkg();
