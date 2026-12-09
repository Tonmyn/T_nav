export default function onRequestGet(context) {
  const eo = context.request?.eo || {}
  const geo = eo.geo || {}
  return new Response(JSON.stringify({
    ipType: String(eo.clientIp || '').includes(':') ? 'ipv6' : 'ipv4',
    geoKeys: Object.keys(geo),
    geo,
  }), { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })
}
