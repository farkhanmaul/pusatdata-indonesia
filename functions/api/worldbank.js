const ALLOWED_WB = {
  'NY.GDP.MKTP.KD.ZG': { title: 'Pertumbuhan PDB Indonesia (Tahunan)', unit: '%' },
  'FP.CPI.TOTL.ZG': { title: 'Inflasi IHK Tahunan Indonesia', unit: '%' },
  'SL.UEM.TOTL.ZS': { title: 'Tingkat Pengangguran Indonesia (% Angkatan Kerja)', unit: '%' },
  'IT.NET.USER.ZS': { title: 'Pengguna Internet Indonesia (% Populasi)', unit: '%' },
};

export async function onRequestGet(context) {
  const { request } = context;
  const u = new URL(request.url);
  const indicator = u.searchParams.get('indicator') || 'NY.GDP.MKTP.KD.ZG';
  if (!ALLOWED_WB[indicator]) {
    return Response.json({ ok: false, error: 'Indikator World Bank tidak valid.' }, { status: 400 });
  }

  const cache = caches.default;
  const cacheKey = new Request(`https://pusatdata-cache.local/wb?ind=${indicator}`);
  const hit = await cache.match(cacheKey);
  if (hit) {
    const r = new Response(hit.body, hit);
    r.headers.set('X-Cache', 'HIT');
    return r;
  }

  const url = `https://api.worldbank.org/v2/country/IDN/indicator/${indicator}?format=json&per_page=25&date=2008:2026`;
  const res = await fetch(url, { headers: { 'User-Agent': 'PusatDataIndonesia/1.0' } });
  const raw = await res.json().catch(() => null);
  const rows = Array.isArray(raw) && Array.isArray(raw[1]) ? raw[1] : [];

  const points = rows
    .filter((r) => typeof r.value === 'number')
    .map((r) => ({ year: r.date, value: Number(r.value.toFixed(2)) }))
    .reverse();

  const out = Response.json(
    {
      ok: true,
      indicator,
      meta: ALLOWED_WB[indicator],
      latest: points[points.length - 1] || null,
      points,
    },
    {
      headers: {
        'Cache-Control': 'public, max-age=3600, s-maxage=43200',
        'X-Cache': 'MISS',
      },
    }
  );
  context.waitUntil(cache.put(cacheKey, out.clone()));
  return out;
}
