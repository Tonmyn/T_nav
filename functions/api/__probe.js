export default function onRequest() {
  return new Response(JSON.stringify({ where: 'functions', runtime: typeof EdgeRuntime !== 'undefined' ? 'edge' : 'unknown', now: Date.now() }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}
