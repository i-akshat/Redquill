# Third-party dependencies

Redquill v3 is built with Vite. Runtime libraries are bundled from npm into
`dist/` at build time; fonts are self-hosted. License texts ship with each
package under `node_modules/` (and in the npm registry) — see the upstream
repositories linked from each package's `package.json`.

| Dependency | Version | License |
| --- | --- | --- |
| React / ReactDOM | 19.3.1 | MIT |
| Three.js | 0.182.0 | MIT |
| @react-three/fiber | 9.8.2 | MIT |
| @react-three/drei | 10.7.9 | MIT |
| GSAP (incl. ScrollTrigger) | 3.15.1 | Standard "no charge" license (gsap.com) |
| Lenis | 1.3.32 | MIT |
| Vite + @vitejs/plugin-react (build/deploy only) | 7.3.8 | MIT |
| Wrangler (deploy only) | latest in package.json | MIT / Apache-2.0 |

| Font | License |
| --- | --- |
| Fraunces | SIL Open Font License 1.1 |
| Caveat | SIL Open Font License 1.1 |
| JetBrains Mono | SIL Open Font License 1.1 |
