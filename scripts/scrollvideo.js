// Records an MP4 of a web page being scrolled like a human would: short flicks with momentum,
// pauses at headings, and one small scroll back up.
// Usage: node scrollvideo.js <url> <out.mp4> [width=1920] [height=1080] [seed=7]
const { chromium } = require('playwright');
const { spawn } = require('child_process');

const [url, out, W = 1920, H = 1080, SEED = 7] = process.argv.slice(2);
if (!url || !out) { console.error('Usage: node scrollvideo.js <url> <out.mp4> [width] [height] [seed]'); process.exit(1); }
const FPS = 30;
let s = +SEED; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
const r = (a, b) => a + rnd() * (b - a);

// Cookie consent buttons (EN, NL, DE, FR, ES)
const CONSENT = [/accept all/i, /allow all/i, /^accept$/i, /^agree$/i, /^allow$/i,
  /alle(s)? (cookies )?accepteren/i, /accepteer/i, /^accepteren$/i, /akkoord/i, /toestaan/i, /prima/i,
  /alle akzeptieren/i, /^akzeptieren$/i, /tout accepter/i, /^accepter$/i, /aceptar todo/i, /^aceptar$/i, /^ok(é|e|ay)?$/i];

// Known chat widgets and consent badges
const HIDE = `[id*=leadinfo i],[class*=leadinfo i],iframe[src*=leadinfo],#hubspot-messages-iframe-container,#intercom-container,
  .intercom-lightweight-app,iframe[title*=chat i],[id*=tawk],[class*=trengo i],#trengo-web-widget,#launcher,[id*=zsiq],.zopim,
  #chat-widget-container,[class*=crisp-client],#CookiebotWidget,.cky-btn-revisit-wrapper,#cmplz-manage-consent,.cmplz-manage-consent
  {display:none!important;visibility:hidden!important}`;

const UA_OS = { darwin: 'Macintosh; Intel Mac OS X 10_15_7', win32: 'Windows NT 10.0; Win64; x64' }[process.platform] || 'X11; Linux x86_64';

(async () => {
  // Uses the regular Google Chrome install, no Playwright browser download needed
  const browser = await chromium.launch({ channel: 'chrome' });
  const major = (await browser.version()).split('.')[0];
  const page = await browser.newPage({
    viewport: { width: +W, height: +H }, deviceScaleFactor: 1,
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
    // A normal user agent: some video hosts block embeds for "HeadlessChrome"
    userAgent: `Mozilla/5.0 (${UA_OS}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`,
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => undefined }));

  await page.goto(url, { waitUntil: 'load', timeout: 60000 });
  await page.waitForLoadState('networkidle', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(1500);

  // Accept cookies. Some sites reload the page after consent, so wait for that.
  for (const t of CONSENT) {
    const b = page.getByRole('button', { name: t }).first();
    if (await b.isVisible().catch(() => false)) {
      await b.click().catch(() => {});
      await page.waitForTimeout(3000);
      await page.waitForLoadState('load').catch(() => {});
      break;
    }
  }
  await page.waitForLoadState('load').catch(() => {});
  await page.waitForTimeout(2000);
  await page.addStyleTag({ content: HIDE }).catch(() => {});

  // Scroll through once quickly so lazy-loaded images and scroll animations are triggered
  const total = () => page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  for (let y = 0; y <= await total(); y += 400) { await page.evaluate(v => scrollTo(0, v), y); await page.waitForTimeout(120); }
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(1500);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' + HIDE });
  const max = await total();

  // Runs before every frame: removes chat widgets, popups and floating elements, keeps a top header bar.
  // Elements are removed rather than hidden, because widgets keep re-applying their own !important styles.
  const clean = () => page.evaluate(() => {
    const W = innerWidth, H = innerHeight;
    for (const e of document.querySelectorAll('body *')) {
      const st = getComputedStyle(e);
      // Max z-index is the usual trick of chat and popup widgets
      if ((parseInt(st.zIndex) || 0) >= 2147483000 || /popupsmart|leadinfo/i.test(e.id + ' ' + e.className)) { e.remove(); continue; }
      if (st.position !== 'fixed' || st.display === 'none' || e.dataset.svKeep) continue;
      const b = e.getBoundingClientRect(); if (b.width < 20 || b.height < 20) continue;
      const z = parseInt(st.zIndex) || 0, full = b.width > W * .9 && b.height > H * .9;
      const isHeader = b.top <= 60 && b.height < H * .35;
      if (e.tagName === 'IFRAME' || (!isHeader && !full) || (full && z >= 1000)) e.remove();
      else if (isHeader) e.dataset.svKeep = 1;
    }
    // Unlock a page that a popup locked. Never set 'auto': the body would become the scroller.
    for (const el of [document.documentElement, document.body])
      if (getComputedStyle(el).overflowY === 'hidden') el.style.setProperty('overflow', 'visible', 'important');
  }).catch(() => {});
  await clean();

  // Reading stops: put headings at ~25% from the top of the screen
  const heads = await page.evaluate(() => [...document.querySelectorAll('h2,h3')]
    .filter(e => e.offsetHeight > 0).map(e => e.getBoundingClientRect().top + scrollY));
  const stops = [...new Set(heads.map(y => Math.round(Math.min(max, Math.max(0, y - +H * 0.25)))))]
    .sort((a, b) => a - b).filter((y, i, a) => i === 0 || y - a[i - 1] > +H * 0.45);
  if (!stops.length || stops.at(-1) < max) stops.push(max);

  // Build the timeline: one scroll position per frame
  const frames = [];
  let y = 0;
  const hold = sec => { for (let i = 0; i < Math.round(sec * FPS); i++) frames.push(y); };
  const flick = d => { // fast start, then momentum that eases out (like a trackpad)
    const T = r(0.55, 0.8) + Math.abs(d) / 2500, n = Math.round(T * FPS), y0 = y;
    for (let i = 1; i <= n; i++) {
      const t = i / n, ramp = Math.min(1, t / 0.08);
      frames.push(Math.round(y0 + d * (1 - Math.pow(1 - t, 3.2)) * (0.85 + 0.15 * ramp)));
    }
    y = y0 + d; frames[frames.length - 1] = y;
  };

  hold(r(1.6, 2.2)); // look at the hero first
  let backDone = false;
  for (const target of stops) {
    while (Math.abs(target - y) > 4) {
      const left = target - y;
      const step = Math.abs(left) < 950 ? left : Math.sign(left) * r(450, 850);
      flick(Math.round(step));
      if (y !== target) hold(r(0.12, 0.45));
    }
    hold(target === max ? 2.0 : r(0.9, 2.2)); // read
    if (!backDone && y > max * 0.45) { // scroll back once to re-check something
      flick(-Math.round(r(220, 340))); hold(r(0.9, 1.3));
      flick(Math.min(max, stops.find(v => v > y) ?? max) - y); hold(r(0.6, 1.2));
      backDone = true;
    }
  }
  console.log(`timeline: ${(frames.length / FPS).toFixed(1)} s, ${stops.length} reading stops`);

  // Capture frame by frame and pipe to ffmpeg: smooth output regardless of machine speed
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'ignore', 'inherit'] });
  let last = null, buf;
  for (const fy of frames) {
    if (fy !== last) {
      await page.evaluate(v => scrollTo(0, v), fy); await clean(); await page.waitForTimeout(15);
      buf = await page.screenshot({ type: 'jpeg', quality: 95 }); last = fy;
    }
    ff.stdin.write(buf);
  }
  ff.stdin.end();
  await new Promise(res => ff.on('close', res));
  await browser.close();
  console.log(`done: ${out}`);
})();
