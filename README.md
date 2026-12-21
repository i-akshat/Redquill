# Redquill

A privacy-first, browser-only code review by Akshat Verma, presented as a dark cinematic paper-and-ink experience. Redquill highlights common risky patterns, explains each match, and offers a conservative safe-edits view — all on your device.

**Live app:** <https://redquill-bz9.pages.dev/>

**The app has no review API, serverless function, account or analytics. Source code stays in the browser and is not saved.** The React Three Fiber scene, GSAP ScrollTrigger, Lenis, fonts and paper textures are built into a static bundle. After the first visit on HTTPS or localhost, the service worker caches the site shell for offline use.

## What it does

- Paste code, choose a language, or drop a text file.
- Includes 61 local pattern checks across 13 languages. Each review runs checks for its selected or detected language; coverage varies by language and includes targeted C++ diagnostics.
- Filter notes by severity, jump from a note to its line, then copy or download the code and a Markdown report.
- Inspect suggested Python bare-exception cleanup and a final newline where applicable. Narrowing a handler can change behavior; Redquill never overwrites your source, and you should review suggestions and run your tests before applying them.
- One cinematic plum-black theme — hot coral, ember and pink accents over warm paper; respect reduced-motion settings.

Redquill reports heuristic findings; it does not assign a code quality score or replace a compiler, security audit or project tests. Automatic language detection makes a best effort across common cues for all 13 languages. JavaScript and TypeScript share syntax, so select a language when a snippet is ambiguous. No source is sent to an API.

## The experience

- **Opening act** — a saturated color-block splash (one red field, one black mark) lifts to reveal a dark stage: a glowing disc orb with gyroscope rings and a quill resting against it. The ribbon arcs around the disc drawing itself with real load progress (fonts + shader warm-up); opening the gate dollies the camera into the disc's face, continuing into the hero world.
- **Hero stage** — a monumental grotesque wordmark (letters stagger in, the accent disc pops) over the same orb world: gyroscope rings, orbiting red-pen margin notes and an ink ribbon loop. Scrolling loosens the wordmark's tracking and dissolves the orb into the next acts.
- **Signature details** — a live clock/coordinate HUD in the header, rotating circular-text badges (hero + credit), a giant outline RED●QUILL wordmark scrubbing past before the desk, a word-by-word manifesto reveal, ghost numerals in the pinned story, and CRT scanlines over the code views.
- **One persistent world** — a single WebGL canvas lives behind the whole page, built on Xenolex's morph system: a 24k-point particle globe around the vermilion disc core morphs globe → galaxy spiral → orbit rings across the story, with hotspot nodes, traveling-pulse bezier arcs, floating code glyphs for depth, and the 6G arc of finding-cards around it all (hover one for its finding tooltip, click to load the sample). A pinned horizontal gallery scrolls the common findings past; completing a review fires a particle checkmark burst formed from sampled glyph points. The backdrop colour itself is choreographed: warm paper for the light acts, deep black for manifesto/story/desk.
- **Choreography** — GSAP ScrollTrigger scrubs the camera poses, the heal wipe, clip-wipe headings, alternating card drifts, the focus-pull desk entrance and the velocity-reactive marquee; Lenis smooths the scroll. An adaptive-quality guard lowers resolution if the device struggles.
- **Reduced motion** — the 3D renders as a still frame, the story stacks vertically, and the custom cursor/ink field are disabled.

## Tech stack

React 19 · Vite · React Three Fiber · drei · Three.js · GSAP + ScrollTrigger · Lenis. The review engine (`review-engine.js`) is a dependency-free module with its own test suite.

## Install the app

Open Redquill on its HTTPS deployment and choose **Install** in the header. On desktop browsers that support installation, the button opens the native prompt. On iPhone or iPad, tap **Install**, then choose **Share → Add to Home Screen**. Other browsers get a short menu guide. The built shell, fonts and app icons are cached for offline use after the first visit.

## Run locally

Node.js 20 or newer. Install dependencies once, then run the dev server:

```powershell
npm install
npm run dev
```

Open http://127.0.0.1:4173. (On Windows you can also double-click `Start-Redquill.bat`.)

## Test and build

Run `npm test`, `npm run check`, and `npm run build`. The build emits the static site to `dist/`. Run `npm run package:release` on Windows to create `release/redquill-static.zip` for distribution.

## Deploy (Cloudflare Pages)

Redquill is hosted on **Cloudflare Pages** (project `redquill` → https://redquill-bz9.pages.dev). Security headers and immutable caching for hashed assets live in `public/_headers`; the Pages project config is `wrangler.toml`.

**From your machine:**

```powershell
npm install
npx wrangler login   # once, browser OAuth
npm run deploy       # builds, then uploads dist/ to the redquill Pages project
```

**Automatic deploys:** `.github/workflows/deploy.yml` deploys on every push to `main`. Add two repository secrets (Settings → Secrets and variables → Actions), created in the Cloudflare dashboard under My Profile → API Tokens (template: Edit Cloudflare Workers — Pages needs *Account · Cloudflare Pages · Edit*):

- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID` (shown on any Pages/Workers page sidebar)

Until the secrets exist the workflow skips itself cleanly. Alternatively, connect the repository in the Pages dashboard (Workers & Pages → Create → Pages → Connect to Git) with build command `npm run build` and output directory `dist`.

You can also deploy the contents of `release/redquill-static.zip` as a static site anywhere; the app expects to be served from its root with `./sw.js` alongside `index.html`.

## GitHub releases and package

Push a version tag matching `package.json`, such as `v3.2.0`, to run the release workflow. It tests and checks the app, builds `dist/`, creates `release/redquill-static.zip`, attaches the ZIP and SHA-256 checksum to a GitHub Release, and publishes the same built static files as [`@i-akshat/redquill`](https://github.com/users/i-akshat/packages/npm/package/redquill) to GitHub Packages. The package is linked to this public repository and is public.

GitHub Packages npm clients still need a token to install public packages. Add this to `.npmrc`:

```ini
@i-akshat:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Then download the package with `npm pack @i-akshat/redquill@3.2.0 --registry=https://npm.pkg.github.com` and extract the archive into the static hosting root.

Serve the site over HTTPS or localhost for offline installation and service worker support.

## Bundled libraries

See THIRD-PARTY-LICENSES.md for pinned versions and notices.
