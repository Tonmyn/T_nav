export default function onRequestGet({ request }) {
  const names = []
  for (const [key] of request.headers) names.push(key)
  return new Response(JSON.stringify({ names }), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}
