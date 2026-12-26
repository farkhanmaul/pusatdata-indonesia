export async function onRequestGet(context) {
  const cache = caches.default;
  const cacheKey = new Request('https://pusatdata-cache.local/bmkg-latest');
  const hit = await cache.match(cacheKey);
  if (hit) {
    const r = new Response(hit.body, hit);
    r.headers.set('X-Cache', 'HIT');
    return r;
  }

  const [autoRes, listRes] = await Promise.all([
    fetch('https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json', { redirect: 'follow', headers: { 'User-Agent': 'PusatDataIndonesia/1.0' } }),
    fetch('https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json', { redirect: 'follow', headers: { 'User-Agent': 'PusatDataIndonesia/1.0' } }),
  ]);

  const autoJson = await autoRes.json().catch(() => null);
  const listJson = await listRes.json().catch(() => null);

  const latest = autoJson?.Infogempa?.gempa || null;
  const recent = (listJson?.Infogempa?.gempa || []).slice(0, 6);

  const out = Response.json(
    { ok: Boolean(latest || recent.length), latest, recent },
    {
      headers: {
        'Cache-Control': 'public, max-age=120, s-maxage=180',
        'X-Cache': 'MISS',
      },
    }
  );
  if (latest || recent.length) {
    context.waitUntil(cache.put(cacheKey, out.clone()));
  }
  return out;
}
