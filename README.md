# Tesla studio

Spin a 3D Tesla with your finger, pick a paint colour like the design studio on tesla.com, and try parts on it: a carbon lip, ducktail or GT wing, window tint and a roof rack.

**Live:** https://assiamahs.github.io/tesla-studio/

Jump straight to a car with the hash: [`#model-y`](https://assiamahs.github.io/tesla-studio/#model-y), `#model-s`, `#model-3`, `#model-x`, `#cybertruck`, `#cybercab`, `#roadster`, `#semi`.

## How it works

- `index.html` + `app.js` are the whole app. No build step and nothing to install; three.js loads from a CDN through an import map, and GitHub Pages serves the repo as it is.
- `cars.json` lists the lineup: real length, paint options, which material is the body paint, the model file, and where that file originally came from.
- `models/` holds the 3D files.
- Add-on parts are not baked into the models. The app builds a top-down height map of whichever car is loaded, finds the trunk edge and roof, and seats the spoiler or rack on the real surface.

## Cars that are not installed yet

Model S, Model 3, Model Y, Cybertruck and Roadster are in the repo. Model X, Cybercab and Semi have picked-out CC BY models (ids in `cars.json`), but Sketchfab only hands out downloads to a signed-in account. To add one: download its glTF from the Sketchfab page linked in `CREDITS.md`, drop it in `models/<id>/`, and add `"file": "models/<id>/scene.gltf"` to that car in `cars.json`.

## Adding or swapping a car

Add an entry to `cars.json` with a `file`. Optional keys: `paint` (exact material names to recolour; otherwise detected), `flip` or `yaw` if it faces the wrong way, `hide` (node-name patterns to hide), `spoilerX` (metres from the tail, if the trunk edge is detected wrong), `mods: false` to turn parts off.

## Sources used while building this

- three.js forum: [changing the colour of a glTF part](https://discourse.threejs.org/t/how-to-change-the-color-of-a-gltf-object/34658), [recolouring only some parts](https://discourse.threejs.org/t/how-to-change-the-color-of-two-objects-or-parts-of-them-gltf/33093), [car configurator concept](https://discourse.threejs.org/t/car-configurator-concept/51190)
- Sketchfab [Data API](https://docs.sketchfab.com/data-api/v3/index.html) for licence-filtered model search and downloads
- r/TeslaLounge on [how far fan models drift from the real Cybertruck](https://www.reddit.com/r/TeslaLounge/comments/e2dwqr/is_there_drawing_blueprint_or_3view_with/)

## Credits and licence

Models are CC BY 4.0 by their authors, listed in [CREDITS.md](CREDITS.md). Code is MIT. Not affiliated with Tesla.
