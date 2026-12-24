# TC Avatar

**English** · [日本語](README.ja.md) · [简体中文](README.zh.md)

TC Avatar is a free browser-based viewer for VRM avatars. [Open TC Avatar](https://tik-choco.github.io/tc-vrm-viewer/)

## Supported formats

| Format | What you can do |
| --- | --- |
| VRM 1.0 and 0.x (`.vrm`) | Open an avatar and read its name, authors and license metadata. |
| VRM Animation (`.vrma`) | Load a VRMA 1.0 file from the **Animation** tab and play it on an open VRM 1.0 or 0.x avatar. The tests cover humanoid bone rotation and hips translation. |

The **Animation** tab also offers a built-in sample motion. Models saved in **Library** can be opened again from the same browser. Opening local VRM and VRMA files and saving models to the library keeps the file contents on your device. The library uses the browser's IndexedDB.

The automated tests use generated models and animation data. They verify loading, animation playback through the avatar's bones, and reopening saved models with a substitute for IndexedDB.

## Local development

```bash
npm install
npm run dev
```

Open the local URL printed by the dev server.

```bash
npm test          # Type-check and run the tests
npm run build     # Type-check and create a production build
npm run preview   # Preview the production build locally
```

The GitHub Pages workflow builds and publishes the viewer under `/tc-vrm-viewer/`.

Production builds include a Content Security Policy that only runs the app's own scripts, WebAssembly, and mistlib's worker. `npm run dev` does not apply it, so check new scripts or workers with `npm run build` and `npm run preview`.

## Third-party licenses

- MIT License for [three.js](https://github.com/mrdoob/three.js), [@pixiv/three-vrm](https://github.com/pixiv/three-vrm), and [Preact](https://github.com/preactjs/preact).
- ISC License for [Lucide](https://github.com/lucide-icons/lucide).

Each VRM model is subject to its own license terms.
