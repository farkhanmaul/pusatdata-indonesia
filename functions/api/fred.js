const ALLOWED_SERIES = {
  FEDFUNDS: { title: 'Suku Bunga Acuan The Fed AS (Fed Funds Rate)', unit: '%', note: 'Berpengaruh langsung terhadap BI Rate, nilai tukar Rupiah, dan arus modal asing.' },
  DGS10: { title: 'Yield Obligasi AS 10 Tahun (US Treasury 10Y)', unit: '%', note: 'Tolok ukur utama biaya utang global dan imbal hasil SBN Indonesia.' },
  DCOILWTICO: { title: 'Harga Minyak Mentah Dunia (WTI Crude Oil)', unit: 'USD/barel', note: 'Variabel krusial asumsi makro APBN dan beban subsidi energi Indonesia.' },
  UNRATE: { title: 'Tingkat Pengangguran AS (Unemployment Rate)', unit: '%', note: 'Indikator siklus ekonomi global dan ekspektasi kebijakan moneter The Fed.' },
  USDIDR: { title: 'Kurs Resmi USD ke IDR (ECB / Frankfurter)', unit: 'Rp', note: 'Acuan kurs harian USD/IDR untuk perdagangan internasional dan asumsi APBN.' },
};

export async function onRequestGet(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  const series = (u.searchParams.get('series') || 'FEDFUNDS').toUpperCase();
  if (!ALLOWED_SERIES[series]) {
    return Response.json({ ok: false, error: 'Seri tidak diizinkan.' }, { status: 400 });
  }

  const cache = caches.default;
  const cacheKey = new Request(`https://pusatdata-cache.local/fred-v2?series=${series}`);
  const hit = await cache.match(cacheKey);
  if (hit) {
    const r = new Response(hit.body, hit);
    r.headers.set('X-Cache', 'HIT');
    return r;
  }

  try {
    let points = [];
    if (series === 'USDIDR') {
      const end = new Date().toISOString().slice(0, 10);
      const start = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
      const res = await fetch(`https://api.frankfurter.app/${start}..${end}?from=USD&to=IDR`);
      const data = await res.json();
      points = Object.entries(data?.rates || {})
        .map(([d, v]) => ({ date: d, value: Math.round(v.IDR) }))
        .sort((a, b) => a.date.localeCompare(b.date));
    } else {
      if (!env.FRED_API_KEY) {
        return Response.json({ ok: false, error: 'FRED_API_KEY belum terkonfigurasi.' }, { status: 500 });
      }
      const limit = series === 'DGS10' || series === 'DCOILWTICO' ? 120 : 48;
      const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&sort_order=desc&limit=${limit}&api_key=${encodeURIComponent(env.FRED_API_KEY)}&file_type=json`;
      const res = await fetch(url, {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Mozilla/5.0 (compatible; PusatDataIndonesia/1.0)',
        },
      });
      if (!res.ok) {
        // Fallback to FRED public CSV endpoint if JSON gateway blocks edge IP
        const csvRes = await fetch(`https://fred.stlouisfed.org/graph/fredgraph.csv?id=${series}`);
        if (!csvRes.ok) {
          return Response.json({ ok: false, error: `FRED upstream HTTP ${res.status}/${csvRes.status}` }, { status: 502 });
        }
        const lines = (await csvRes.text()).trim().split(/\r?\n/).slice(1);
        points = lines
          .map((l) => l.split(','))
          .filter((p) => p.length >= 2 && p[1] && p[1] !== '.')
          .slice(-limit)
          .map(([d, v]) => ({ date: d, value: Number(v) }))
          .filter((p) => Number.isFinite(p.value));
      } else {
        const data = await res.json();
        points = (data?.observations || [])
          .filter((o) => o.value && o.value !== '.')
          .map((o) => ({ date: o.date, value: Number(o.value) }))
          .filter((o) => Number.isFinite(o.value))
          .reverse();
      }
    }

    const out = Response.json(
      {
        ok: true,
        series,
        meta: ALLOWED_SERIES[series],
        latest: points[points.length - 1] || null,
        points,
      },
      {
        headers: {
          'Cache-Control': 'public, max-age=900, s-maxage=3600, stale-while-revalidate=86400',
          'X-Cache': 'MISS',
        },
      }
    );
    if (points.length) context.waitUntil(cache.put(cacheKey, out.clone()));
    return out;
  } catch (err) {
    return Response.json({ ok: false, error: `FRED fetch error: ${String(err?.message || err)}` }, { status: 502 });
  }
}
