// iDIRECTOR NVIDIA relay for Cloudflare Workers.
// GitHub Pages is static-only and NVIDIA sends no CORS headers, so the
// Pages build needs this relay. The caller's NVIDIA key arrives in the
// Authorization header and is only forwarded to NVIDIA — never logged,
// stored, or hardcoded.

const NVIDIA_CHAT_URL = 'https://integrate.api.nvidia.com/v1/chat/completions';
const ALLOWED_ORIGINS = new Set([
  'https://blueisbetta.github.io',
  'https://www.getidirector.com',
  'https://getidirector.com',
  'https://idirector.vercel.app',
]);

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
  if (ALLOWED_ORIGINS.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}

export default {
  async fetch(request) {
    const cors = corsHeaders(request);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (request.method !== 'POST') {
      return Response.json({ error: 'Method not allowed — POST only.' }, { status: 405, headers: cors });
    }
    if (!cors['Access-Control-Allow-Origin']) {
      return Response.json({ error: 'Origin not allowed.' }, { status: 403, headers: cors });
    }
    let upstream;
    try {
      upstream = await fetch(NVIDIA_CHAT_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': request.headers.get('Authorization') || '',
        },
        body: await request.text(),
      });
    } catch (err) {
      return Response.json({ error: 'NVIDIA relay could not reach the NVIDIA API.' }, { status: 502, headers: cors });
    }
    const headers = new Headers(cors);
    const contentType = upstream.headers.get('content-type');
    if (contentType) headers.set('Content-Type', contentType);
    return new Response(upstream.body, { status: upstream.status, headers });
  },
};
