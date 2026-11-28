// GET /api/bing —— 返回 Bing 每日壁纸的元数据
// Bing 的 JSON 接口没有 CORS 头，浏览器不能直连，所以由函数代理一次。
export async function onRequestGet() {
  const url = 'https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=zh-CN'

  try {
    const upstream = await fetch(url, {
      headers: {
        // 带一个正常的 UA，个别网络环境下不带会被拒
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36',
        Accept: 'application/json',
      },
    })

    if (!upstream.ok) {
      return json({ error: `upstream ${upstream.status}` }, 502)
    }

    const data = await upstream.json()
    const img = data?.images?.[0] || {}
    const body = {
      url: img.url ? `https://www.bing.com${img.url}` : '',
      title: img.title || '',
      copyright: img.copyright || '',
      copyrightlink: img.copyrightlink || '',
    }

    return json(body, 200, {
      // 上游是 private，这里自己给缓存：边缘一天、浏览器一小时
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    })
  } catch (error) {
    return json({ error: error.message }, 502)
  }
}

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      ...extra,
    },
  })
}
