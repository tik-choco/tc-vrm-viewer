# TC Avatar

**English** · [日本語](README.ja.md) · [简体中文](README.zh.md)

A fast, **private, browser-based viewer for VRM avatar models**. Load a `.vrm`
file, inspect its metadata, tweak facial expressions in real time, and import
models shared through tc-storage — all rendered locally with three.js. Local
`.vrm` files and exported tc-storage bundles are opened on your device and are
never uploaded. Share links and live rooms receive models from other people
over a network connection.

Built with Preact · TypeScript · Vite · three.js / [@pixiv/three-vrm](https://github.com/pixiv/three-vrm).

## Highlights

- 🎭 **Instant preview** — drag & drop a `.vrm` file (or pick one) and orbit
  around it with lighting and a ground grid.
- 🙂 **Expression control** — live blend-shape sliders, one-tap expression
  presets (happy, angry, sad, relaxed, surprised) when the model has them, and
  an idle auto-blink.
- 🎬 **Animation playback** — drop a `.vrma` animation onto the file area or
  load one from the **Animation** tab; it plays on your avatar. A built-in
  sample animation is also available.
- 🗂️ **Local library** — imported models are kept in IndexedDB, so they are one
  click away next time.
- 🌗 **Light & dark themes** — light by default, with a one-tap toggle that is
  remembered across sessions and applies to the 3D scene too.
- 🔒 **Private by design** — all parsing and rendering happen in your browser.
- 🤝 **tc-storage interop** — import VRM files from tc-storage bundles on your
  device, or receive models through share links and live rooms over P2P.

## Which import paths need a connection

| Import path | Where | Connection |
| --- | --- | --- |
| Local `.vrm` / `.glb` file | **Choose a file**, or drop it onto the file area | None — read on your device |
| Exported tc-storage bundle (`.json`) | **Choose a file**, or drop it onto the file area | None — read on your device |
| Local `.vrma` animation | **Animation** tab, or drop it onto the file area | None — read on your device |
| Models already in **Library** | **Library** | None — stored in your browser |
| tc-storage share link | **Storage** tab | Network — the model is downloaded from other peers |
| Live room | **Live room** tab | Network — the model is received from the sender in the room |

Once the viewer has loaded, local files, exported bundles, and the library keep
working offline. Share links and rooms need a network connection.

## Getting started

```bash
npm install
npm run dev
```

Then open the printed local URL. Select **Try a sample avatar** in the viewer
to preview the bundled model. To load your own, drop a `.vrm` file into the
file area or select **Choose a file**.

[Open the sample avatar locally](http://localhost:5173/?sample), or add `?sample`
to the printed URL if it uses a different port. Saved models take priority.

### Import a tc-storage bundle

1. Use **Choose a file** in the left sidebar to select an exported tc-storage
   bundle (`.json`) containing a VRM or GLB model, or drop the bundle onto
   **Drop a model here**.
2. Select the imported model in **Library** to open it.

The bundle is read on your device, so this works without a network connection.

## Live room

1. Get the room ID from the person sharing the model through tc-storage.
2. Open the **Live room** tab, enter the ID in **Room ID**, and click
   **Join (receive-only)**.
3. When the sender shares the model in that room, select it in **Library** to
   open it.

Joining a room needs a network connection to reach the sender.

The P2P receive feature is powered by [`@tik-choco/mistlib`](https://www.npmjs.com/package/@tik-choco/mistlib),
an ordinary npm dependency — no Rust toolchain, no separate build step, and no
private repository access needed.

If the module ever fails to load (e.g. an unsupported browser), the rest of the
app (local VRM loading, bundle import, the model library, expressions, theming)
still works — the Live room and Storage panels simply show a setup hint instead.

## Scripts

```bash
npm run dev       # start the dev server
npm test          # type-check + run the unit tests
npm run build     # type-check and produce a production build in dist/
npm run preview   # preview the production build locally
```

## Deployment

Pushing to `main` triggers the GitHub Pages workflow
(`.github/workflows/deploy-pages.yml`), which builds with
`VITE_BASE_PATH=/tc-vrm-viewer/` and publishes `dist/` to Pages. Set the
repository's Pages source to "GitHub Actions". `@tik-choco/mistlib` is
installed from the public npm registry, so CI needs no access to any private
repository.

## Third-party licenses

- [three.js](https://github.com/mrdoob/three.js) — MIT License
- [@pixiv/three-vrm](https://github.com/pixiv/three-vrm) — MIT License
- [preact](https://github.com/preactjs/preact) — MIT License
- [lucide](https://github.com/lucide-icons/lucide) — ISC License

This repository does not include any sample VRM models. VRM models are each
subject to their own license terms.
