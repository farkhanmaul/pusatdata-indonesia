const BPS_BASE = 'https://webapi.bps.go.id/v1/api';

export async function onRequestGet(context) {
  const { request, env } = context;
  if (!env.BPS_API_KEY) {
    return Response.json({ ok: false, error: 'BPS_API_KEY belum terkonfigurasi.' }, { status: 500 });
  }

  const u = new URL(request.url);
  const kind = u.searchParams.get('kind') || 'indicators';
  const domain = (u.searchParams.get('domain') || '0000').replace(/[^0-9]/g, '').slice(0, 4) || '0000';
  const page = Math.max(1, Math.min(20, parseInt(u.searchParams.get('page') || '1', 10) || 1));

  let upstream;
  let ttl = 3600;
  if (kind === 'domains') {
    upstream = `${BPS_BASE}/domain/type/all/key/${env.BPS_API_KEY}/`;
    ttl = 86400;
  } else if (kind === 'indicators') {
    upstream = `${BPS_BASE}/list/model/indicators/domain/${domain}/page/${page}/key/${env.BPS_API_KEY}/`;
  } else if (kind === 'pressrelease') {
    upstream = `${BPS_BASE}/list/model/pressrelease/domain/${domain}/page/${page}/key/${env.BPS_API_KEY}/`;
  } else if (kind === 'publication') {
    upstream = `${BPS_BASE}/list/model/publication/domain/${domain}/page/${page}/key/${env.BPS_API_KEY}/`;
  } else {
    return Response.json({ ok: false, error: 'Jenis endpoint BPS tidak valid.' }, { status: 400 });
  }

  const cache = caches.default;
  const cacheKey = new Request(`https://pusatdata-cache.local/bps?kind=${kind}&domain=${domain}&page=${page}`);
  const hit = await cache.match(cacheKey);
  if (hit) {
    const r = new Response(hit.body, hit);
    r.headers.set('X-Cache', 'HIT');
    return r;
  }

  const res = await fetch(upstream, { headers: { 'User-Agent': 'PusatDataIndonesia/1.0' } });
  const raw = await res.json().catch(() => null);
  if (!res.ok || !raw || raw.status !== 'OK') {
    return Response.json({ ok: false, error: 'Data BPS sementara tidak tersedia untuk wilayah ini.' }, { status: 502 });
  }

  const meta = Array.isArray(raw.data) ? raw.data[0] : {};
  const items = Array.isArray(raw.data) && Array.isArray(raw.data[1]) ? raw.data[1] : [];

  const out = Response.json(
    { ok: true, kind, domain, meta, items },
    {
      headers: {
        'Cache-Control': `public, max-age=600, s-maxage=${ttl}, stale-while-revalidate=86400`,
        'X-Cache': 'MISS',
      },
    }
  );
  context.waitUntil(cache.put(cacheKey, out.clone()));
  return out;
}
