---
name: scrollvideo
description: Records an MP4 of an existing web page being scrolled like a human would (flicks with momentum, short pauses at headings, optionally one small scroll back). Works for one site or a whole list and removes cookie banners, chat widgets and popups. Use for "scroll video", "scrolling website video", "screen recording of a website", "video scrolling through the site", "website showcase video", "scrollvideo", "video door de site scrollen".
---

# Scrollvideo

Opens a web page in the regular Google Chrome (headless, through Playwright), scrolls it frame by frame and pipes the frames into ffmpeg. The result is a smooth MP4 with no cursor and no stutter.

## Requirements

Google Chrome, Node.js, ffmpeg and Playwright (in `scripts/node_modules`). Playwright's own Chromium download is not needed, because the script uses `channel: 'chrome'`.

**Before the first recording, check the setup.** If `scripts/node_modules/playwright` is missing, or the script exits with "is not installed", run the setup script from the skill folder. It only installs what is missing and is safe to run again:
- macOS / Linux: `bash scripts/setup.sh`
- Windows: `powershell -ExecutionPolicy Bypass -File scripts\setup.ps1`

If it reports that Homebrew is missing, do not try to install Homebrew yourself, because it needs the user's computer password. Show the user the command the setup prints, ask them to run it in their own terminal, and run the setup again afterwards.

## Workflow

1. **Ask for what is missing**: the URL(s) and the output folder. Without a folder, use `~/Downloads`. The default size is 1920×1080. Use 1080×1920 for Reels, Stories or TikTok. A portrait size automatically emulates a phone (390 px wide viewport, touch, mobile user agent), so the site shows its real mobile layout, sharply scaled up to the output size. For a tablet version, add `--tablet` (for example 1536×2048 portrait or 2048×1536 landscape): it emulates a tablet at 820 px (portrait) or 1180 px (landscape) wide. Without `--tablet`, a portrait size always gives the phone layout and a landscape size the desktop layout.
2. **Record** each site:
   ```
   node "<skill dir>/scripts/scrollvideo.js" <url> "<folder>/<name>-scroll.mp4" [width] [height] [seed] [--back] [--tablet]
   ```
   Add `--back` only when asked: it scrolls back up once halfway, as if re-checking something.
   Name each file after its domain, without www and TLD: `https://www.example.com` becomes `example-scroll.mp4`. One site takes 1 to 2 minutes. For a list, run the sites one after another as a background task, not in parallel. Do not wrap the command in `timeout`, because that command does not exist on macOS.
3. **Check every video.** This step is mandatory. Make a strip of six frames per video and look at it:
   ```
   d=$(ffprobe -v error -show_entries format=duration -of csv=p=0 video.mp4)
   ffmpeg -loglevel error -y -i video.mp4 -vf "fps=6/$d,scale=420:-1,tile=6x1" -frames:v 1 check.jpg
   ```
   For many sites, stack the strips with `vstack` and review them in one image. When in doubt, extract a single full-size frame (`-ss <sec> -frames:v 1`). Look for:
   - **Chat or popup widgets.** Lead-identification widgets such as Leadinfo greet the visitor with the name of their company ("Hi there <your company>!"). That must never stay in a video.
   - **Cookie banners** that were not dismissed.
   - **Error messages in embedded videos**, such as "We couldn't verify the security of your connection".
   - **A page that does not scroll**: every frame shows the same top section.
4. **Fix and re-record** where needed. If a fix also applies to other sites, add it to the script.
5. **Report** the output folder and the duration per site, plus anything you fixed or noticed. Mention behaviour that comes from the site itself, such as a header that hides while scrolling down.

## What the script already handles

- **Cookie consent.** It clicks common accept buttons in English, Dutch, German, French and Spanish, then waits, because some sites reload the page after consent.
- **Lazy loading.** It scrolls through the page quickly once, so images and scroll animations are loaded before recording.
- **A normal browser identity.** It uses a regular user agent and hides `navigator.webdriver`. Without this, some video hosts block embedded hero videos.
- **Cleaning before every frame** (`clean()`):
  - Removes elements with a z-index of 2147483000 or higher, the usual trick of chat and popup widgets (Leadinfo, Popupsmart and similar).
  - Removes floating (`fixed`) elements that are not a header bar, and floating iframes.
  - Keeps a fixed header at the top (`top ≤ 60px`, less than 35% of the screen height).
  - Removes widgets instead of hiding them, because they keep re-applying their own `!important` styles.
  - If html or body has `overflow: hidden` because a popup locked the page, it sets `visible`. Never use `auto`: the body then becomes the scroll container and the video stays stuck at the top.
- **Scroll behaviour.** Reading stops sit at h2 and h3 headings, about 25% from the top of the screen. Each flick starts softly and glides to a stop over about half a second. Long stretches are split into flicks of 450 to 850 px with very short pauses in between, and reading stops last 0.5 to 1 second. With `--back`, it scrolls back up 220 to 340 px once past the middle of the page and then continues. The video holds still a little longer at the start and the end.
- **Animations keep playing**, also while the page holds still, because every frame is a fresh capture. The page clock (Date, timers, requestAnimationFrame) advances exactly 1/30 s per frame. CSS animations and videos run on real time, so their playback rate is lowered to match the capture speed. Recording therefore takes about three times the video length.
- **Seed.** The same seed gives the same video. Another seed gives different pauses and flick distances, which helps when one take does not flow well.

## Limitations

- Pages that scroll inside their own container instead of the window are not supported. You can tell when the video stays at the top even though the overflow fix above does not apply. Find the container and point `scrollTo` at it.
- CSS animations and videos are slowed down using an average of the capture speed, so their tempo can be slightly off. JS animations are frame-exact.
- The skill needs a local agent such as Claude Code. It does not work in a regular Claude chat, which has no open internet access, no Chrome and no access to local folders.
