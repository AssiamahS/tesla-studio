# Tesla studio

Spin a 3D Tesla with your finger, pick a paint colour like the design studio on tesla.com, and try parts on it: a carbon lip, ducktail or GT wing, window tint and a roof rack.

**Live:** https://assiamahs.github.io/tesla-studio/

Jump straight to a car with the hash: [`#model-y`](https://assiamahs.github.io/tesla-studio/#model-y), `#model-s`, `#model-3`, `#model-x`, `#cybertruck`, `#cybercab`, `#roadster`, `#semi`.

## How it works

- `index.html` + `app.js` are the whole app. No bundler; three.js loads from a CDN through an import map.
- `cars.json` lists the lineup: real length, paint options, which material is the body paint, and where the 3D file comes from.
- Nothing heavy is built on your own machine. On every push GitHub Actions runs `tools/build-models.mjs` (downloads each model, converts it to a compressed `.glb`), then `tools/shoot.mjs` (renders every car in a headless browser), then publishes to GitHub Pages. Preview renders land at `/previews/<car>.png`.
- Add-on parts are not baked into the models. The app builds a top-down height map of whichever car is loaded, finds the trunk edge and roof, and seats the spoiler or rack on the real surface.

## Installing the last three cars

Model S, Model 3, Model Y, Cybertruck and Roadster are fetched from public mirrors. Model X, Cybercab and Semi are only downloadable from Sketchfab, which needs a free account token:

1. Sign in at sketchfab.com, open **Settings → Password & API** and copy the API token.
2. `gh secret set SKETCHFAB_TOKEN -R AssiamahS/tesla-studio` and paste it.
3. `gh workflow run deploy.yml -R AssiamahS/tesla-studio`

## Adding or swapping a car

Add an entry to `cars.json` with one `source`: `glb` (direct URL), `gltf` (folder URL holding `scene.gltf`) or `sketchfab` (model id). Optional keys: `paint` (exact material names to recolour; otherwise detected), `flip` or `yaw` if it faces the wrong way, `hide` (node-name patterns to hide), `spoilerX` (metres from the tail, if the trunk edge is detected wrong), `mods: false` to turn parts off.

## Run locally (optional)

```bash
npm install
node tools/build-models.mjs
npx http-server .
```

## Sources used while building this

- three.js forum: [changing the colour of a glTF part](https://discourse.threejs.org/t/how-to-change-the-color-of-a-gltf-object/34658), [recolouring only some parts](https://discourse.threejs.org/t/how-to-change-the-color-of-two-objects-or-parts-of-them-gltf/33093), [car configurator concept](https://discourse.threejs.org/t/car-configurator-concept/51190)
- Sketchfab [Data API](https://docs.sketchfab.com/data-api/v3/index.html) for licence-filtered model search and downloads
- r/TeslaLounge on [how far fan models drift from the real Cybertruck](https://www.reddit.com/r/TeslaLounge/comments/e2dwqr/is_there_drawing_blueprint_or_3view_with/)
- [glTF Transform](https://gltf-transform.dev/cli) for Meshopt and WebP compression

## Credits and licence

Models are CC BY 4.0 by their authors, listed in [CREDITS.md](CREDITS.md). Code is MIT. Not affiliated with Tesla.
