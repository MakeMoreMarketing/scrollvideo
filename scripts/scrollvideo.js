// Records an MP4 of a web page being scrolled like a human would: short flicks with momentum,
// and short pauses at headings. Optionally one small scroll back up halfway (--back).
// Usage: node scrollvideo.js <url> <out.mp4> [width=1920] [height=1080] [seed=7] [--back] [--tablet]
const { spawn, spawnSync } = require('child_process');
const SETUP = process.platform === 'win32' ? 'scripts\\setup.ps1' : 'scripts/setup.sh';
let chromium;
try { ({ chromium } = require('playwright')); }
catch { console.error(`Playwright is not installed. Run ${SETUP} in the skill folder first.`); process.exit(2); }
if (spawnSync('ffmpeg', ['-version']).error) { console.error(`ffmpeg is not installed. Run ${SETUP} in the skill folder first.`); process.exit(2); }

const args = process.argv.slice(2), BACK = args.includes('--back'), TABLET = args.includes('--tablet');
const [url, out, W = 1920, H = 1080, SEED = 7] = args.filter(a => !a.startsWith('--'));
if (!url || !out) { console.error('Usage: node scrollvideo.js <url> <out.mp4> [width] [height] [seed] [--back] [--tablet]'); process.exit(1); }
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

// Device emulation, so the site shows its real layout for that device:
// --tablet: tablet viewport (820 px wide portrait, 1180 px landscape), touch, tablet user agent
// portrait output without --tablet: phone (390 px wide viewport), touch, mobile user agent
// otherwise: desktop at the output size. The render is scaled up to the output size.
const MOBILE = !TABLET && +H > +W;
const CSS_W = TABLET ? (+W >= +H ? 1180 : 820) : MOBILE ? 390 : +W;
const VW = CSS_W, VH = Math.round(CSS_W * H / W), DPR = +W / VW;
const TOUCH = MOBILE || TABLET;
const k = VH / 1080; // scroll distances scale with the viewport height
const UA_OS = { darwin: 'Macintosh; Intel Mac OS X 10_15_7', win32: 'Windows NT 10.0; Win64; x64' }[process.platform] || 'X11; Linux x86_64';

(async () => {
  // Uses the regular Google Chrome install, no Playwright browser download needed
  const browser = await chromium.launch({ channel: 'chrome' });
  const major = (await browser.version()).split('.')[0];
  const page = await browser.newPage({
    viewport: { width: VW, height: VH }, deviceScaleFactor: DPR, isMobile: TOUCH, hasTouch: TOUCH,
    locale: Intl.DateTimeFormat().resolvedOptions().locale,
    // A normal user agent: some video hosts block embeds for "HeadlessChrome"
    userAgent: MOBILE
      ? `Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Mobile Safari/537.36`
      : TABLET
      ? `Mozilla/5.0 (Linux; Android 14; Pixel Tablet) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`
      : `Mozilla/5.0 (${UA_OS}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`,
  });
  await page.addInitScript(() => Object.defineProperty(navigator, 'webdriver', { get: () => undefined }));
  // Controllable page clock (Date, timers, requestAnimationFrame). Runs normally until recording starts.
  await page.clock.install();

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
  const stops = [...new Set(heads.map(y => Math.round(Math.min(max, Math.max(0, y - VH * 0.25)))))]
    .sort((a, b) => a - b).filter((y, i, a) => i === 0 || y - a[i - 1] > VH * 0.45);
  if (!stops.length || stops.at(-1) < max) stops.push(max);

  // Build the timeline: one scroll position per frame
  const frames = [];
  let y = 0;
  const hold = sec => { for (let i = 0; i < Math.round(sec * FPS); i++) frames.push(y); };
  const flick = d => { // quick but soft start, then a long momentum tail that glides to a stop (like a trackpad)
    const T = r(0.95, 1.25) + Math.abs(d) / (1800 * k), n = Math.round(T * FPS), y0 = y;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      frames.push(Math.round(y0 + d * (1 - Math.pow(1 - Math.pow(t, 1.35), 5))));
    }
    y = y0 + d; frames[frames.length - 1] = y;
  };

  hold(r(1.6, 2.2)); // look at the hero first
  let backDone = !BACK;
  for (const target of stops) {
    while (Math.abs(target - y) > 4) {
      const left = target - y;
      const step = Math.abs(left) < 950 * k ? left : Math.sign(left) * r(450, 850) * k;
      flick(Math.round(step));
      if (y !== target) hold(r(0.03, 0.15));
    }
    hold(target === max ? 2.0 : r(0.45, 1.1)); // read
    if (!backDone && y > max * 0.45) { // scroll back once to re-check something
      flick(-Math.round(r(220, 340) * k)); hold(r(0.5, 0.8));
      flick(Math.min(max, stops.find(v => v > y) ?? max) - y); hold(r(0.3, 0.6));
      backDone = true;
    }
  }
  console.log(`timeline: ${(frames.length / FPS).toFixed(1)} s, ${stops.length} reading stops`);

  // Capture frame by frame and pipe to ffmpeg: smooth output regardless of machine speed
  const ff = spawn('ffmpeg', ['-loglevel', 'error', '-y', '-f', 'image2pipe', '-framerate', String(FPS), '-i', '-', '-vf', `scale=${W}:${H}:flags=lanczos`,
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', out],
    { stdio: ['pipe', 'ignore', 'inherit'] });
  // Capture every frame, also while the page holds still, so animations keep playing.
  // JS animations: the page clock advances exactly one frame (1/30 s) per capture.
  // CSS animations and videos run on real time, so slow them down to match the capture speed.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Animation.enable').catch(() => {});
  const setRate = rate => Promise.all([
    cdp.send('Animation.setPlaybackRate', { playbackRate: rate }).catch(() => {}),
    page.evaluate(v => document.querySelectorAll('video').forEach(m => { try { m.playbackRate = v; } catch {} }),
      Math.max(0.0625, rate)).catch(() => {}),
  ]);
  for (const ahead of [1000, 5000, 30000, 120000])
    if (await page.clock.pauseAt(Date.now() + ahead).then(() => true, () => false)) break;
  const STEP = 1000 / FPS;
  let avg = 120; // ms per captured frame, measured as we go
  await setRate(STEP / avg);
  for (let i = 0; i < frames.length; i++) {
    const t0 = Date.now();
    await page.evaluate(v => scrollTo(0, v), frames[i]); await clean();
    await page.clock.runFor(STEP);
    ff.stdin.write(await page.screenshot({ type: 'jpeg', quality: 95 }));
    avg = avg * 0.9 + (Date.now() - t0) * 0.1;
    if (i % 15 === 14) await setRate(STEP / avg);
  }
  ff.stdin.end();
  await new Promise(res => ff.on('close', res));
  await browser.close();
  console.log(`done: ${out}`);
})();
