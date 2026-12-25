// Öppnar gamla länkar i Chromium och kontrollerar var de hamnar. Den gamla
// adressen svaras ur docs/ på samma sätt som GitHub Pages (404.html med
// status 404 för okända sökvägar), rideau.nu ur det byggda Rideau-repot.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'

const OLD = 'https://biljetter.sollentunadansochscenskola.se'
const NEW = 'https://rideau.nu'
const HOST = 'https://annan-sajt.example'
const site = fileURLToPath(new URL('../docs', import.meta.url))
const rideau = process.env.RIDEAU_REPO
if (!rideau || !existsSync(join(rideau, 'dist/index.html'))) {
  console.error('Sätt RIDEAU_REPO till en byggd kopia av sds-ticketing-poc (npm run build).')
  process.exit(1)
}

let failures = 0
function ok(cond, label) {
  console.log(`${cond ? 'OK  ' : 'FAIL'} ${label}`)
  if (!cond) failures++
}

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }
function pagesResponse(root, pathname) {
  let file = join(root, decodeURIComponent(pathname))
  if (existsSync(file) && statSync(file).isDirectory()) file = join(file, 'index.html')
  const found = existsSync(file)
  if (!found) file = join(root, '404.html')
  if (!existsSync(file)) return { status: 404, body: 'saknas' }
  return { status: found ? 200 : 404, contentType: TYPES[extname(file)] ?? 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: readFileSync(file) }
}

const embedEvents = readFileSync(join(rideau, 'docs/public-embed.example.json'), 'utf8')
const browser = await chromium.launch()

/** `blank`: rideau.nu svarar med en tom sida, så att adressen kan läsas som
 * den såg ut innan Rideau hinner skriva om den. */
async function newPage({ javaScriptEnabled = true, blank = false } = {}) {
  const context = await browser.newContext({ javaScriptEnabled })
  const requests = []
  await context.route('**/*', (route) => {
    const request = route.request()
    const url = new URL(request.url())
    requests.push({ url: request.url(), referer: request.headers().referer ?? null })
    if (url.origin === OLD) return route.fulfill(pagesResponse(site, url.pathname))
    if (url.origin === NEW && blank) return route.fulfill({ contentType: 'text/html', body: '<!doctype html><title>tom</title>' })
    if (url.origin === NEW) return route.fulfill(pagesResponse(join(rideau, 'dist'), url.pathname))
    if (url.origin === HOST) return route.fulfill({ contentType: 'text/html', body: hostPage })
    if (url.pathname.endsWith('/public-embed')) return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: embedEvents })
    return route.abort()
  })
  return { page: await context.newPage(), requests, close: () => context.close() }
}

// Två inbäddningar med varsin skripttagg, precis som koden från admin.
const embedCode = (layout) => `<div class="rideau-widget" data-layout="${layout}" data-events="test-slapp,varshow-2027"></div><script async src="${OLD}/embed.js"></script>`
const hostPage = `<!doctype html><meta charset="utf-8"><title>Annan sajt</title>${embedCode('grid')}<p>Text</p>${embedCode('agenda')}`

try {
  ok(readFileSync(join(site, 'index.html')).equals(readFileSync(join(site, '404.html'))), 'index.html och 404.html är identiska')
  ok(existsSync(join(site, '.nojekyll')), '.nojekyll finns')
  const aasa = readFileSync(join(site, '.well-known/apple-app-site-association'))
  ok(aasa.equals(readFileSync(join(rideau, 'public/.well-known/apple-app-site-association'))), 'app-länkfilen är samma som i Rideau')

  // === Länkarna ===
  const id = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
  const links = [
    '/',
    '/#/kop/vinterforestallning',
    `/#/biljett?order=${id}`,
    '/#/villkor/sds',
    '/#/skylt?o=l&e=vinterforestallning',
    '/#/admin/valkommen#access_token=pahittad.token-1_2&expires_in=3600&refresh_token=pahittad&token_type=bearer&type=invite',
    '/#access_token=pahittad&type=recovery',
    '/#/kop/%C3%A5%20%C3%A4?x=1%262',
    '/?utm_source=affisch&a=1#/kop/vinterforestallning',
    `/app/biljett/#order=${id}`,
    '/app/skanner/#code=ABCDEFGH',
    '/kop-avbrutet/',
    '//annan-sajt.example/',
  ]
  await Promise.all(links.map(async (link) => {
    const { page, requests, close } = await newPage({ blank: true })
    const label = link.replace(/=pahittad[^&]*/g, '=…')
    await page.goto(OLD + link, { waitUntil: 'commit' }).catch(() => {})
    await page.waitForURL((url) => url.origin === NEW, { timeout: 10000 }).catch(() => {})
    ok(page.url() === NEW + link, `${label}: hela adressen är oförändrad efter domänen`)
    ok(requests.filter((r) => r.url.startsWith(NEW)).every((r) => r.referer === null), `${label}: lämnar inte ut var besökaren kom ifrån`)
    ok(requests.every((r) => !r.url.includes('#') && !r.url.includes('pahittad') && !r.url.includes(id)), `${label}: delen efter # skickas aldrig till en server`)
    await close()
  }))

  // Bakåtknappen ska inte fastna på den gamla adressen.
  {
    const { page, close } = await newPage()
    await page.goto(HOST)
    await page.goto(`${OLD}/kop-avbrutet/`).catch(() => {})
    await page.waitForURL(`${NEW}/kop-avbrutet/`)
    ok((await page.textContent('h1')) === 'Köpet är inte klart.', '/kop-avbrutet/ visar rätt sida')
    await page.goBack()
    ok(page.url().startsWith(HOST), 'bakåt går till sidan före, inte till omdirigeringen')
    await close()
  }

  // /app/biljett/ har en egen vidarekoppling till bekräftelsesidan.
  {
    const { page, close } = await newPage()
    await page.goto(`${OLD}/app/biljett/#order=${id}`).catch(() => {})
    await page.waitForURL(`${NEW}/#/biljett?order=${id}`, { timeout: 5000 }).catch(() => {})
    ok(page.url() === `${NEW}/#/biljett?order=${id}`, '/app/biljett/ leder hela vägen till bekräftelsesidan')
    await close()
  }

  // Utan JavaScript finns en vanlig länk.
  {
    const { page, close } = await newPage({ javaScriptEnabled: false })
    await page.goto(`${OLD}/`)
    ok((await page.getAttribute('#link', 'href')) === `${NEW}/` && (await page.isVisible('#link')), 'utan JavaScript: synlig länk till rideau.nu')
    await close()
  }

  // === Inbäddningen ===
  {
    const { page, requests, close } = await newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.goto(HOST)
    await page.waitForFunction(() => [...document.querySelectorAll('.rideau-widget')].every((w) => w.shadowRoot?.querySelector('a[href]')), null, { timeout: 10000 })
    const widgets = await page.evaluate(() => [...document.querySelectorAll('.rideau-widget')].map((w) => [...w.shadowRoot.querySelectorAll('a[href]')].map((a) => a.href)))
    ok(widgets.length === 2 && widgets.every((hrefs) => hrefs.length > 0), 'gamla inbäddningskoden: båda widgetarna på sidan visas')
    ok(widgets.flat().every((href) => href.startsWith(`${NEW}/#/`)), 'alla länkar i widgetarna går till rideau.nu')
    ok(requests.filter((r) => r.url === `${NEW}/embed.js`).length === 1, 'widgeten laddas en gång')
    const fonts = await page.evaluate(async () => {
      await document.fonts.ready
      return Promise.all([400, 700, 800].map((w) => document.fonts.load(`${w} 16px "Rideau Manrope"`).then((f) => f.length)))
    })
    ok(fonts.every((n) => n === 1) && requests.filter((r) => r.url.endsWith('.woff2')).every((r) => r.url.startsWith(`${NEW}/fonts/`)), 'typsnitten laddas från rideau.nu')
    ok(errors.length === 0, 'inga skriptfel')
    await close()
  }
} finally {
  await browser.close()
}

console.log(failures ? `\n${failures} kontroll(er) misslyckades.` : '\nAlla kontroller godkända.')
process.exit(failures ? 1 : 0)
