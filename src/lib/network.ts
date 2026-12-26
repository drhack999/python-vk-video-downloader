export const RESTRICTED_COUNTRIES = new Set(['RU', 'IR', 'CN'])

export const RU_DIRECT_DOMAINS = [
  'vk.com',
  'vkvideo.ru',
  'vk.ru',
  'm.vk.com',
  'rutube.ru',
  'ok.ru',
  'odnoklassniki.ru',
  'dzen.ru',
  'my.mail.ru',
  'video.mail.ru',
  'mail.ru',
  '1tv.ru',
  'smotrim.ru',
  'ntv.ru',
  'pikabu.ru',
  'ya.ru',
  'yandex.ru',
  'yandex.net',
] as const

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const PROBE_TIMEOUT_MS = 4000

export type IpProbe = {
  ip: string
  country?: string
  city?: string
  org?: string
  source: string
  latencyMs: number
}

export type ReachabilityItem = {
  key: 'youtube' | 'instagram' | 'tiktok'
  label: string
  ok: boolean
  status?: number
  latencyMs: number
}

export type RoutingStatus =
  | 'split_ok'
  | 'not_split'
  | 'direct_ru'
  | 'restricted_other'
  | 'global_only'
  | 'unavailable'

export type RoutingVerdict = {
  status: RoutingStatus
  restrictedGlobal: boolean
  sameIp: boolean
}

export type NetworkReport = {
  checkedAt: number
  global: IpProbe | null
  ru: IpProbe | null
  reachability: ReachabilityItem[]
  verdict: RoutingVerdict
}

export function isRuDomain(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^www\./, '')
  if (!host) return false
  if (/(^|\.)yandex\.[a-z.]+$/.test(host)) return true
  return RU_DIRECT_DOMAINS.some(domain => host === domain || host.endsWith(`.${domain}`))
}

export function shouldBypassProxyForUrl(url: string, bypassRuProxy: boolean): boolean {
  if (!bypassRuProxy) return false
  try {
    return isRuDomain(new URL(url).hostname)
  } catch {
    return false
  }
}

export type EffectiveProxy = {
  mode: 'none' | 'proxy' | 'direct-bypass'
  proxy?: string
  args: string[]
  stripEnv: boolean
}

export function resolveEffectiveProxy(
  url: string,
  proxy: string | undefined,
  bypassRuProxy: boolean,
): EffectiveProxy {
  const clean = proxy?.trim()
  if (!clean) {
    if (shouldBypassProxyForUrl(url, bypassRuProxy)) {
      return {mode: 'direct-bypass', args: ['--proxy', ''], stripEnv: true}
    }
    return {mode: 'none', args: [], stripEnv: false}
  }
  if (shouldBypassProxyForUrl(url, bypassRuProxy)) {
    return {mode: 'direct-bypass', args: ['--proxy', ''], stripEnv: true}
  }
  return {mode: 'proxy', proxy: clean, args: ['--proxy', clean], stripEnv: false}
}

export function stripProxyEnv(env: NodeJS.ProcessEnv = process.env): NodeJS.ProcessEnv {
  const next: NodeJS.ProcessEnv = {...env}
  for (const key of ['HTTP_PROXY', 'HTTPS_PROXY', 'ALL_PROXY', 'http_proxy', 'https_proxy', 'all_proxy']) {
    delete next[key]
  }
  return next
}

export function isRestrictedCountry(country?: string): boolean {
  if (!country) return false
  return RESTRICTED_COUNTRIES.has(country.trim().toUpperCase())
}

export function isValidPublicIp(ip: string): boolean {
  const trimmed = ip.trim()
  if (!trimmed) return false
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)) {
    const parts = trimmed.split('.').map(Number)
    if (parts.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return false
    const [a, b] = parts as [number, number, number, number]
    if (a === 0 || a === 10 || a === 127) return false
    if (a === 169 && b === 254) return false
    if (a === 172 && b >= 16 && b <= 31) return false
    if (a === 192 && b === 168) return false
    if (a === 198 && (b === 18 || b === 19)) return false
    if (a >= 224) return false
    return true
  }
  if (trimmed.includes(':')) {
    const lower = trimmed.toLowerCase()
    if (lower === '::' || lower === '::1') return false
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80:')) return false
    return /^[0-9a-f:]+$/i.test(lower)
  }
  return false
}

export function maskIp(ip: string): string {
  const trimmed = ip.trim()
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(trimmed)) {
    const [a, b] = trimmed.split('.')
    return `${a}.${b}.*.*`
  }
  if (trimmed.includes(':')) {
    const parts = trimmed.split(':').filter(Boolean)
    return `${parts.slice(0, 2).join(':') || '::'}:*`
  }
  return '*.*.*.*'
}

export function classifyRouting(global: IpProbe | null, ru: IpProbe | null): RoutingVerdict {
  if (!global) {
    return {status: 'unavailable', restrictedGlobal: false, sameIp: false}
  }

  const gCountry = global.country?.toUpperCase()
  const rCountry = ru?.country?.toUpperCase()
  const sameIp = Boolean(ru && ru.ip === global.ip)

  if (gCountry === 'IR' || gCountry === 'CN') {
    return {status: 'restricted_other', restrictedGlobal: true, sameIp}
  }

  if (gCountry === 'RU') {
    if (!ru || rCountry === 'RU') {
      return {status: 'direct_ru', restrictedGlobal: true, sameIp}
    }
    return {status: 'restricted_other', restrictedGlobal: true, sameIp}
  }

  if (isRestrictedCountry(gCountry)) {
    return {status: 'restricted_other', restrictedGlobal: true, sameIp}
  }

  if (!ru) {
    return {status: 'global_only', restrictedGlobal: false, sameIp: false}
  }

  if (sameIp) {
    return {status: 'not_split', restrictedGlobal: false, sameIp: true}
  }

  if (rCountry === 'RU') {
    return {status: 'split_ok', restrictedGlobal: false, sameIp: false}
  }

  return {status: 'not_split', restrictedGlobal: false, sameIp: false}
}

export function parseCloudflareTrace(body: string): {ip?: string; country?: string} {
  const result: {ip?: string; country?: string} = {}
  for (const line of body.split(/\r?\n/)) {
    const idx = line.indexOf('=')
    if (idx <= 0) continue
    const key = line.slice(0, idx).trim()
    const value = line.slice(idx + 1).trim()
    if (key === 'ip' && isValidPublicIp(value)) result.ip = value
    if (key === 'loc' && /^[A-Z]{2}$/i.test(value)) result.country = value.toUpperCase()
  }
  return result
}

function cleanCountry(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined
  const upper = value.trim().toUpperCase()
  return /^[A-Z]{2}$/.test(upper) ? upper : undefined
}

async function timedFetch(url: string, init: RequestInit = {}, timeoutMs = PROBE_TIMEOUT_MS): Promise<{res: Response; latencyMs: number}> {
  const start = Date.now()
  const res = await fetch(url, {
    ...init,
    signal: AbortSignal.timeout(timeoutMs),
  })
  return {res, latencyMs: Math.max(1, Date.now() - start)}
}

export async function lookupIpCountry(ip: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<Pick<IpProbe, 'country' | 'city' | 'org'> | undefined> {
  if (!isValidPublicIp(ip)) return undefined

  const encoded = encodeURIComponent(ip)

  // Primary: ipinfo.io/{ip}/json (verified live; strips hostname to avoid embedding raw IP)
  try {
    const {res} = await timedFetch(`https://ipinfo.io/${encoded}/json`, {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {country?: string; city?: string; org?: string}
      const country = cleanCountry(data.country)
      if (country) {
        return {country, city: data.city, org: data.org}
      }
    }
  } catch {
    // next fallback
  }

  // Fallback 1: ipwho.is/{ip}
  try {
    const {res} = await timedFetch(`https://ipwho.is/${encoded}`, {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {success?: boolean; country_code?: string; city?: string; connection?: {isp?: string}}
      const country = data.success === false ? undefined : cleanCountry(data.country_code)
      if (country) {
        return {country, city: data.city, org: data.connection?.isp}
      }
    }
  } catch {
    // next fallback
  }

  // Fallback 2: api.country.is/{ip} (works on some networks/VPN nodes)
  try {
    const {res} = await timedFetch(`https://api.country.is/${encoded}`, {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {country?: string}
      const country = cleanCountry(data.country)
      if (country) return {country}
    }
  } catch {
    // unreachable
  }

  return undefined
}

export async function probeGlobalIp(timeoutMs = PROBE_TIMEOUT_MS): Promise<IpProbe | null> {
  // 1. ipwho.is (fast, clean JSON, HTTPS)
  try {
    const {res, latencyMs} = await timedFetch('https://ipwho.is/', {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {
        success?: boolean
        ip?: string
        country_code?: string
        city?: string
        connection?: {isp?: string; org?: string}
      }
      if (data.success !== false && typeof data.ip === 'string' && isValidPublicIp(data.ip)) {
        return {
          ip: data.ip,
          country: cleanCountry(data.country_code),
          city: data.city,
          org: data.connection?.isp ?? data.connection?.org,
          source: 'ipwho.is',
          latencyMs,
        }
      }
    }
  } catch {
    // fallback
  }

  // 2. free.freeipapi.com/api/v1/json (direct endpoint skipping 307 redirect)
  try {
    const {res, latencyMs} = await timedFetch(
      'https://free.freeipapi.com/api/v1/json',
      {headers: {Accept: 'application/json'}},
      timeoutMs,
    )
    if (res.ok) {
      const data = (await res.json()) as {
        ipAddress?: string
        countryCode?: string
        cityName?: string
        asnOrganization?: string
      }
      if (typeof data.ipAddress === 'string' && isValidPublicIp(data.ipAddress)) {
        return {
          ip: data.ipAddress,
          country: cleanCountry(data.countryCode),
          city: data.cityName,
          org: data.asnOrganization,
          source: 'freeipapi',
          latencyMs,
        }
      }
    }
  } catch {
    // fallback
  }

  // 3. ipinfo.io/json (never keep hostname field)
  try {
    const {res, latencyMs} = await timedFetch('https://ipinfo.io/json', {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {ip?: string; country?: string; city?: string; org?: string}
      if (typeof data.ip === 'string' && isValidPublicIp(data.ip)) {
        return {
          ip: data.ip,
          country: cleanCountry(data.country),
          city: data.city,
          org: data.org,
          source: 'ipinfo.io',
          latencyMs,
        }
      }
    }
  } catch {
    // fallback
  }

  // 4. Cloudflare trace (plain text key=value)
  try {
    const {res, latencyMs} = await timedFetch('https://www.cloudflare.com/cdn-cgi/trace', {}, timeoutMs)
    if (res.ok) {
      const trace = parseCloudflareTrace(await res.text())
      if (trace.ip) {
        return {
          ip: trace.ip,
          country: trace.country,
          source: 'cloudflare',
          latencyMs,
        }
      }
    }
  } catch {
    // fallback
  }

  // 5. api.country.is (last resort)
  try {
    const {res, latencyMs} = await timedFetch('https://api.country.is/', {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {ip?: string; country?: string}
      if (typeof data.ip === 'string' && isValidPublicIp(data.ip)) {
        return {
          ip: data.ip,
          country: cleanCountry(data.country),
          source: 'country.is',
          latencyMs,
        }
      }
    }
  } catch {
    // failed
  }

  return null
}

export async function probeRuIp(timeoutMs = PROBE_TIMEOUT_MS): Promise<IpProbe | null> {
  // 1. api.ipgeo.ru (verified live direct .ru echo API, JSON {ok, ip, country})
  try {
    const {res, latencyMs} = await timedFetch('https://api.ipgeo.ru/', {headers: {Accept: 'application/json'}}, timeoutMs)
    if (res.ok) {
      const data = (await res.json()) as {ok?: boolean; ip?: string; country?: string}
      if (data.ok !== false && typeof data.ip === 'string' && isValidPublicIp(data.ip)) {
        const directCountry = cleanCountry(data.country)
        const geo = directCountry ? undefined : await lookupIpCountry(data.ip, timeoutMs)
        return {
          ip: data.ip,
          country: directCountry ?? geo?.country,
          city: geo?.city,
          org: geo?.org,
          source: 'api.ipgeo.ru',
          latencyMs,
        }
      }
    }
  } catch {
    // fallback to Yandex
  }

  // 2. ipv4-internet.yandex.net (requires Origin/Referer/UA or returns literal "127.0.0.1")
  try {
    const {res, latencyMs} = await timedFetch(
      'https://ipv4-internet.yandex.net/api/v0/ip',
      {
        headers: {
          'User-Agent': BROWSER_UA,
          Origin: 'https://yandex.ru',
          Referer: 'https://yandex.ru/internet/',
          Accept: 'application/json, text/plain, */*',
        },
      },
      timeoutMs,
    )
    if (res.ok) {
      const raw = (await res.text()).trim().replace(/^"|"$/g, '')
      if (isValidPublicIp(raw)) {
        const geo = await lookupIpCountry(raw, timeoutMs)
        return {
          ip: raw,
          country: geo?.country,
          city: geo?.city,
          org: geo?.org,
          source: 'yandex.net',
          latencyMs,
        }
      }
    }
  } catch {
    // failed
  }

  return null
}

async function probeEndpoint(
  key: ReachabilityItem['key'],
  label: string,
  url: string,
  method: 'GET' | 'HEAD',
  acceptStatus: (status: number) => boolean,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<ReachabilityItem> {
  const start = Date.now()
  try {
    const res = await fetch(url, {
      method,
      redirect: 'manual',
      headers: {'User-Agent': BROWSER_UA},
      signal: AbortSignal.timeout(timeoutMs),
    })
    return {
      key,
      label,
      ok: acceptStatus(res.status),
      status: res.status,
      latencyMs: Math.max(1, Date.now() - start),
    }
  } catch {
    return {
      key,
      label,
      ok: false,
      latencyMs: Math.max(1, Date.now() - start),
    }
  }
}

export async function diagnoseNetwork(timeoutMs = PROBE_TIMEOUT_MS): Promise<NetworkReport> {
  const [global, ru, youtube, instagram, tiktok] = await Promise.all([
    probeGlobalIp(timeoutMs),
    probeRuIp(timeoutMs),
    probeEndpoint('youtube', 'YouTube', 'https://www.youtube.com/generate_204', 'GET', s => s === 204 || (s >= 200 && s < 400), timeoutMs),
    probeEndpoint('instagram', 'Instagram', 'https://www.instagram.com/', 'HEAD', s => s >= 200 && s < 500, timeoutMs),
    probeEndpoint('tiktok', 'TikTok', 'https://www.tiktok.com/', 'HEAD', s => s >= 200 && s < 500, timeoutMs),
  ])

  const verdict = classifyRouting(global, ru)
  return {
    checkedAt: Date.now(),
    global,
    ru,
    reachability: [youtube, instagram, tiktok],
    verdict,
  }
}
