# Redquill

A privacy-first, browser-only code review by Akshat Verma, with a warm paper-and-ink interface. Redquill highlights common risky patterns, explains each match, and offers a conservative safe-edits view.

**Live app:** <https://redquilll.netlify.app/>

**The app has no review API, serverless function, account or analytics. Source code stays in the browser and is not saved.** The Three.js scene, GSAP ScrollTrigger, Lenis, fonts, paper textures and review rules are shipped locally. After the first visit on HTTPS or localhost, the service worker caches the site shell for offline use.

## What it does

- Paste code, choose a language, or drop a text file.
- Includes 61 local pattern checks across 13 languages. Each review runs checks for its selected or detected language; coverage varies by language and includes targeted C++ diagnostics.
- Filter notes by severity, jump from a note to its line, then copy or download the code and a Markdown report.
- Inspect suggested Python bare-exception cleanup and a final newline where applicable. Narrowing a handler can change behavior; Redquill never overwrites your source, and you should review suggestions and run your tests before applying them.
- Toggle light and dark themes; respect reduced-motion settings.

Redquill reports heuristic findings; it does not assign a code quality score or replace a compiler, security audit or project tests. Automatic language detection makes a best effort across common cues for all 13 languages. JavaScript and TypeScript share syntax, so select a language when a snippet is ambiguous. No source is sent to an API.

## Install the app

Open Redquill on its HTTPS deployment and choose **Install** in the header. On desktop browsers that support installation, the button opens the native prompt. On iPhone or iPad, tap **Install**, then choose **Share → Add to Home Screen**. Other browsers get a short menu guide. The site shell, libraries, fonts, and app icons are cached for offline use after the first visit.

## Run locally

Node.js 20 or newer is enough; there are no npm dependencies to install. Run npm run dev and open http://127.0.0.1:4173. The preview server serves static files only.

## Test and build

Run npm test, npm run check, and npm run build. The cross-platform build creates the static site in dist/. Run npm run package:release on Windows to create release/redquill-static.zip for distribution.

## Deploy

**Netlify:** import the repository; the included netlify.toml builds the site and publishes dist/. It also sets security headers and static asset caching. Or deploy the contents of release/redquill-static.zip as a static site.

**Vercel:** import the repository; vercel.json runs the Node.js build and publishes dist/.

**GitHub Pages:** put the project files at the repository root, enable Pages from the main branch root, and deploy. .nojekyll is included.

## GitHub releases and package

Push a version tag matching `package.json`, such as `v2.2.2`, to run the release workflow. It tests and checks the app, builds dist/, creates `release/redquill-static.zip`, attaches the ZIP and SHA-256 checksum to a GitHub Release, and publishes the same local-only files as [`@i-akshat/redquill`](https://github.com/users/i-akshat/packages/npm/package/redquill) to GitHub Packages. The package is linked to this public repository and is public.

GitHub Packages npm clients still need a token to install public packages. Add this to `.npmrc`:

```ini
@i-akshat:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Then download the package with `npm pack @i-akshat/redquill@2.2.2 --registry=https://npm.pkg.github.com` and extract the archive into the static hosting root.

Serve the site over HTTPS or localhost for offline installation and service worker support. Opening index.html directly as a file URL does not support browser modules.

## Bundled libraries

See THIRD-PARTY-LICENSES.md for pinned versions and notices.
