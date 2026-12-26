const ALLOWED_SERIES = {
  FEDFUNDS: { title: 'Suku Bunga Acuan The Fed AS (Fed Funds Rate)', unit: '%', note: 'Berpengaruh langsung terhadap BI Rate, nilai tukar Rupiah, dan arus modal asing.' },
  DGS10: { title: 'Yield Obligasi AS 10 Tahun (US Treasury 10Y)', unit: '%', note: 'Tolok ukur utama biaya utang global dan imbal hasil SBN Indonesia.' },
  DCOILWTICO: { title: 'Harga Minyak Mentah Dunia (WTI Crude Oil)', unit: 'USD/barel', note: 'Variabel krusial asumsi makro APBN dan beban subsidi energi Indonesia.' },
  UNRATE: { title: 'Tingkat Pengangguran AS (Unemployment Rate)', unit: '%', note: 'Indikator siklus ekonomi global dan ekspektasi kebijakan moneter The Fed.' },
};

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.FRED_API_KEY) {
    return Response.json({ ok: false, error: 'FRED_API_KEY belum terkonfigurasi.' }, { status: 500 });
  }

  const u = new URL(request.url);
  const series = (u.searchParams.get('series') || 'FEDFUNDS').toUpperCase();
  if (!ALLOWED_SERIES[series]) {
    return Response.json({ ok: false, error: 'Seri FRED tidak termasuk dalam daftar yang diizinkan.' }, { status: 400 });
  }

  const cache = caches.default;
  const cacheKey = new Request(`https://pusatdata-cache.local/fred?series=${series}`);
  const hit = await cache.match(cacheKey);
  if (hit) {
    const r = new Response(hit.body, hit);
    r.headers.set('X-Cache', 'HIT');
    return r;
  }

  const limit = series === 'DGS10' || series === 'DCOILWTICO' ? 120 : 48;
  const url = `https://api.stlouisfed.org/fred/series/observations?series_id=${series}&sort_order=desc&limit=${limit}&api_key=${env.FRED_API_KEY}&file_type=json`;
  const res = await fetch(url, { headers: { 'User-Agent': 'PusatDataIndonesia/1.0' } });
  const data = await res.json().catch(() => null);
  if (!res.ok || !Array.isArray(data?.observations)) {
    return Response.json({ ok: false, error: 'Gagal mengambil data seri FRED.' }, { status: 502 });
  }

  const points = data.observations
    .filter((o) => o.value && o.value !== '.')
    .map((o) => ({ date: o.date, value: Number(o.value) }))
    .filter((o) => Number.isFinite(o.value))
    .reverse();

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
  context.waitUntil(cache.put(cacheKey, out.clone()));
  return out;
}
