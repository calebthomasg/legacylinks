const sources = ['facebook','instagram','linkedin','email','messenger','sms','whatsapp'];
const allowed = new Set(['other','internal','direct_or_unknown', ...sources, ...sources.map(s => s + '_link')]);
const blocks = new Set(['header','hero','trailhead','family-chat','memories','say-hello']);

export async function POST(request: Request) {
  if (request.headers.get('origin') !== new URL(request.url).origin ||
      request.headers.get('content-type') !== 'application/json' ||
      Number(request.headers.get('content-length') ?? 999) > 512)
    return new Response(null,{status:403});
  const data = await request.json().catch(() => null);
  if (!data || !allowed.has(data.source) ||
      !(data.event === 'view' && data.block === 'page' ||
        data.event === 'signup_click' && blocks.has(data.block)))
    return new Response(null,{status:400});

  const {event,source,block} = data;
  if (process.env.VERCEL_ENV !== 'production') {
    console.info('homepage_preview', {event,source,block});
  } else {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return new Response(null,{status:503});
    const result = await fetch(url + '/rest/v1/rpc/count_homepage_action', {
      method:'POST', headers:{apikey:key,'Content-Type':'application/json'},
      body: JSON.stringify({p_event:event,p_source:source,p_block:block}),
      cache:'no-store'
    });
    if (!result.ok) return new Response(null,{status:503});
  }
  return new Response(null,{status:204});
}
