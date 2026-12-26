export async function onRequestGet({ env }) {
  return Response.json(
    {
      ok: true,
      bpsConfigured: Boolean(env.BPS_API_KEY),
      fredConfigured: Boolean(env.FRED_API_KEY),
    },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
