export default function onRequest() {
  const info = {
    where: 'functions',
    hasProcess: typeof process !== 'undefined',
    nodeVersion: typeof process !== 'undefined' ? process.version : null,
    hasBuffer: typeof Buffer !== 'undefined',
    hasEdgeRuntime: typeof EdgeRuntime !== 'undefined',
    hasCaches: typeof caches !== 'undefined',
    hasWebCrypto: !!(globalThis.crypto && globalThis.crypto.subtle),
    hasFetch: typeof fetch !== 'undefined',
    ua: typeof navigator !== 'undefined' ? navigator.userAgent : null,
  }
  return new Response(JSON.stringify(info), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
