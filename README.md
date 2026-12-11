# Redquill

A privacy-first, browser-only code review by Akshat Verma, with a warm paper-and-ink interface. Redquill highlights common risky patterns, explains each match, and offers a conservative safe-edits view.

**The app has no review API, serverless function, account or analytics. Source code stays in the browser and is not saved.** The Three.js scene, GSAP ScrollTrigger, Lenis, fonts, paper textures and review rules are shipped locally. After the first visit on HTTPS or localhost, the service worker caches the site shell for offline use.

## What it does

- Paste code, choose a language, or drop a text file.
- Run 45 local checks for common security, correctness, performance and maintainability issues, including targeted C and C++ diagnostics.
- Filter notes by severity, jump from a note to its line, then copy or download the code and a Markdown report.
- See a conservative Python bare-exception cleanup and a final newline where applicable. Other behavior-changing edits are left for you to review.
- Toggle light and dark themes; respect reduced-motion settings.

Redquill reports heuristic findings; it does not assign a code quality score or replace a compiler, security audit or project tests. Automatic language detection covers common Python, JavaScript, TypeScript, C and C++ cues. Select a language when detection is uncertain. No source is sent to an API.

## Run locally

Node.js 20 or newer is enough; there are no npm dependencies to install. Run npm run dev and open http://127.0.0.1:4173. The preview server serves static files only.

## Test and build the deployment ZIP

Run npm test, then npm run build. The build creates release/redquill-static.zip. It contains only the static site, its bundled libraries and fonts, licenses, and hosting configuration. The archive is ready to upload to Netlify or unpack at the root of a GitHub repository.

## Deploy

**Netlify:** import the repository with no build command and publish directory . The included netlify.toml sets security headers and static asset caching. Or upload release/redquill-static.zip.

**GitHub Pages:** put the project files at the repository root, enable Pages from the main branch root, and deploy. .nojekyll is included.

## GitHub releases and package

Push a version tag such as `v2.1.0` to run the release workflow. It runs the test suite, builds `release/redquill-static.zip`, attaches the ZIP and SHA-256 checksum to a GitHub Release, and publishes the same local-only files as `@i-akshat/redquill` to GitHub Packages. The package is linked to this repository through its package metadata.

GitHub Packages creates npm packages as private by default. To make the package installable by everyone, open the package's settings after the first publish and change its visibility to public. GitHub documents that this visibility change cannot be reversed. The release ZIP remains downloadable from the public release either way.

GitHub Packages npm access uses a token. Add this to `.npmrc` to install the package:

```ini
@i-akshat:registry=https://npm.pkg.github.com
//npm.pkg.github.com/:_authToken=${GITHUB_TOKEN}
```

Then install with `npm pack @i-akshat/redquill@2.1.0 --registry=https://npm.pkg.github.com` and extract the archive into the static hosting root.

Serve the site over HTTPS or localhost for offline installation and service worker support. Opening index.html directly as a file URL does not support browser modules.

## Bundled libraries

See THIRD-PARTY-LICENSES.md for pinned versions and notices.
