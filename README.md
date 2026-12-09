# scrollvideo

A [Claude Code](https://claude.com/claude-code) skill that turns any web page into a smooth MP4 of someone scrolling through it.

The scrolling looks human rather than robotic. It moves in flicks that start softly and glide to a stop like a trackpad, and it pauses briefly at each heading. Optionally it scrolls back up once halfway, as if re-checking something. Cookie banners, chat widgets and newsletter popups are removed, and there is no mouse cursor. You can use the result as a website showcase, in a portfolio, in a year-in-review video or in a launch post.

Ask Claude Code for something like:

> Make scroll videos of example.com and example.org and put them in ~/Videos/showcase

Claude then records each site, checks every video for leftover popups or broken embeds, and re-records where needed.

## How it works

- Opens the page in your regular Google Chrome (headless, via Playwright).
- Accepts cookies, then scrolls through once so lazy-loaded images and animations are ready.
- Plans a timeline of scroll positions with reading stops at h2 and h3 headings.
- Captures the page frame by frame at 30 fps and pipes the frames into ffmpeg (H.264, CRF 18). The output is smooth, however fast or slow your machine is.
- Keeps animations running at their real speed, also while the page holds still. The page clock advances exactly one frame per capture, and CSS animations and videos are slowed down to match the capture speed.

## Installation

You need Google Chrome, Node.js, ffmpeg and Claude Code.

**macOS**

1. Install [Google Chrome](https://www.google.com/chrome/).
2. Install Claude Code:
   ```
   curl -fsSL https://claude.ai/install.sh | bash
   ```
3. Install [Homebrew](https://brew.sh) if you don't have it, then run:
   ```
   brew install node ffmpeg
   ```

**Windows**

1. Install Google Chrome and Claude Code.
2. Run:
   ```
   winget install OpenJS.NodeJS Gyan.FFmpeg
   ```

**Add the skill**

Clone the repo into your skills folder and install Playwright. You don't need Playwright's own browser download, because the skill uses your regular Chrome.

```
git clone https://github.com/MakeMoreMarketing/scrollvideo ~/.claude/skills/scrollvideo
cd ~/.claude/skills/scrollvideo/scripts
PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1 npm install
```

To use the skill in one project only, clone it into that project's `.claude/skills/` folder instead.

## Running the script directly

The script also works without Claude:

```
node scripts/scrollvideo.js <url> <out.mp4> [width=1920] [height=1080] [seed=7] [--back]
```

- For a vertical video (Reels, Stories, TikTok), use a width of 1080 and a height of 1920.
- `--back` adds one small scroll back up halfway through the page.
- The seed changes the rhythm of the pauses and flicks. The same seed always gives the same video.

## Limitations

- Pages that scroll inside their own container instead of the browser window are not supported.
- CSS animations and videos are slowed down using an average capture speed, so their tempo can be slightly off. JS animations are frame-exact.
- The skill needs a local agent such as Claude Code. A regular Claude chat cannot run it, because it has no open internet access, no Chrome and no access to your files.

## License

MIT
