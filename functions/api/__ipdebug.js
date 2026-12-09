export default function onRequestGet(context) {
  const info = {
    contextKeys: Object.keys(context || {}),
    requestKeys: Object.keys(context?.request || {}),
    requestProto: Object.getOwnPropertyNames(Object.getPrototypeOf(context?.request || {})).slice(0, 30),
    hasEo: !!context?.request?.eo,
    eoKeys: context?.request?.eo ? Object.keys(context.request.eo) : [],
  }
  return new Response(JSON.stringify(info), {
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  })
}
