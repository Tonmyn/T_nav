export default function onRequest() {
  return new Response(JSON.stringify({ where: 'cloud-functions', runtime: typeof process !== 'undefined' ? 'node' : 'unknown', now: Date.now() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}
