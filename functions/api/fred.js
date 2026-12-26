const ALLOWED_SERIES = {
  USDIDR: { title: 'Kurs Resmi USD ke IDR (ECB / Frankfurter)', unit: 'Rp', note: 'Acuan kurs harian USD/IDR untuk perdagangan internasional dan asumsi APBN.' },
  SGDIDR: { title: 'Kurs Resmi SGD ke IDR (ECB / Frankfurter)', unit: 'Rp', note: 'Acuan kurs Dolar Singapura terhadap Rupiah (mitra dagang & investasi utama RI).' },
  EURIDR: { title: 'Kurs Resmi EUR ke IDR (ECB / Frankfurter)', unit: 'Rp', note: 'Acuan kurs Euro terhadap Rupiah (European Central Bank).' },
  FEDFUNDS: { title: 'Suku Bunga Acuan The Fed AS (FRED: FEDFUNDS)', unit: '%', note: 'Berpengaruh langsung terhadap BI Rate, nilai tukar Rupiah, dan arus modal asing.' },
  DGS10: { title: 'Yield Obligasi AS 10 Tahun (FRED: DGS10)', unit: '%', note: 'Tolok ukur utama biaya utang global dan imbal hasil SBN Indonesia.' },
  DCOILWTICO: { title: 'Harga Minyak Mentah Dunia WTI (FRED: DCOILWTICO)', unit: 'USD/barel', note: 'Variabel krusial asumsi makro APBN dan beban subsidi energi Indonesia.' },
  UNRATE: { title: 'Tingkat Pengangguran AS (FRED: UNRATE)', unit: '%', note: 'Indikator siklus ekonomi global dan ekspektasi kebijakan moneter The Fed.' },
};

export async function onRequestGet(context) {
  const { request, env } = context;
  const u = new URL(request.url);
  const series = (u.searchParams.get('series') || 'USDIDR').toUpperCase();
  if (!ALLOWED_SERIES[series]) {
    return Response.json({ ok: false, error: 'Seri tidak diizinkan.' }, { status: 400 });
  }

  let points = [];
  if (series.endsWith('IDR')) {
    const base = series.slice(0, 3);
    const end = new Date().toISOString().slice(0, 10);
    const start = new Date(Date.now() - 180 * 86400000).toISOString().slice(0, 10);
    const res = await fetch(`https://api.frankfurter.app/${start}..${end}?from=${base}&to=IDR`);
    const data = await res.json();
    points = Object.entries(data?.rates || {})
      .map(([d, v]) => ({ date: d, value: Math.round(v.IDR) }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } else {
    // Load verified FRED official snapshot from Pages assets (stlouisfed.org blocks CF Worker-to-CF fetches with 502)
    const snapRes = await env.ASSETS.fetch(new Request(new URL('/data/fred-snapshot.json', u.origin)));
    if (snapRes.ok) {
      const snap = await snapRes.json();
      points = snap[series] || [];
    }
  }

  return Response.json(
    {
      ok: points.length > 0,
      series,
      meta: ALLOWED_SERIES[series],
      latest: points[points.length - 1] || null,
      points,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=900, s-maxage=3600, stale-while-revalidate=86400',
      },
    }
  );
}
