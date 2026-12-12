<div align="center">

# LAST LIGHT

### Survive the night.

A first-person shooter that runs in the browser. Hold a ruined outpost in a foggy pine forest as the sun goes down and the drones close in.

[![Play now](https://img.shields.io/badge/PLAY%20NOW-e87b4f?style=for-the-badge&logoColor=white)](https://sudarsan2507-hue.github.io/Last_Ligth/)
[![Deploy to GitHub Pages](https://github.com/sudarsan2507-hue/Last_Ligth/actions/workflows/pages.yml/badge.svg)](https://github.com/sudarsan2507-hue/Last_Ligth/actions/workflows/pages.yml)
![three.js](https://img.shields.io/badge/three.js-WebGL%202-000000?logo=threedotjs)
![esbuild](https://img.shields.io/badge/bundled%20with-esbuild-FFCF00?logo=esbuild&logoColor=black)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE)

![Last Light main menu](docs/screenshots/main-menu.jpg)

</div>

## Overview

Last Light is a wave survival FPS built from scratch on three.js. There is no install and no account: open the link and play. The whole game ships as one HTML page and one JavaScript bundle, with procedural audio and no external art assets.

**Play it here: https://sudarsan2507-hue.github.io/Last_Ligth/**

## Screenshots

| | |
| :---: | :---: |
| ![Dusk over the forest](docs/screenshots/dusk-forest.jpg) | ![Wave incoming](docs/screenshots/wave-incoming.jpg) |
| *Dusk over the pine forest, with bloom and distance fog* | *A new wave announces itself* |
| ![The ruined outpost](docs/screenshots/ruined-outpost.jpg) | ![Main menu](docs/screenshots/main-menu.jpg) |
| *Concrete cover at the outpost, with the radar tracking drones* | *Mode select, settings and controls* |

## Weapons, maps and progression

- **Four guns, two slots.** VK-12 Carbine or Rook SMG as your primary, Longbow bolt rifle or Warden DMR as your secondary. Pick them on the menu and watch each one assemble part by part.
- **Guns with working parts.** Gloved hands on the grip and handguard, a bolt carrier that cycles with each shot, ejected casings, magazine swaps on reload, a working bolt on the Longbow, and an inspect animation (T).
- **Gunfeel.** Layered gun audio (mechanical click, crack, thump, body, and an echo tail that changes with the map), casing tinkles, reload and bolt foley, animated hitmarkers with headshot and kill variants, damage numbers, a spring-driven viewmodel kick with an FOV punch, bullet holes and dust puffs, and drones that get shoved by hits.
- **Movement.** Sprint without a meter, dash (E, once in the air too), climb ledges (Space), and slide downhill to pick up speed.
- **Five maps.** Ruined Outpost (storm-soaked forest with rain and lightning), Relay Yard (smoggy industrial yard with smokestacks on the skyline), Frozen Sawmill (snowfall and frosted pines) and Oasis Quarry (desert with cacti and mesas). Each has its own sky, fog, light, ground, weather, cover and wave mix.
- **VIT Chennai campus.** The real VIT Chennai campus as a Survival map, built in Blender from OpenStreetMap data and checked against satellite imagery: AB1 to AB4, the library, Gazebo, the main lawns, the sports complex, the men's and ladies' hostels, and the shops and food court. 48 places are named: zone names in teal, grounds in green and buildings in orange, plus a readout at the top of the screen that says where you are (for example *VIT CHENNAI · MAIN LAWNS · CRICKET GROUND*). Buildings are solid, windows light up after dusk, drones fly above the academic blocks, and the campus wall is the edge of the map. Team Battle still uses the Outpost.
- **Light and dark.** Your flashlight helps drones find you. Flares (G) pull them away. A generator powers the lamps and radar; if it falls, crouch beside it to repair it.
- **Progression.** XP and levels, perks and weapon finishes that unlock as you level, rotating challenges, combo multipliers and kill-streak rewards.

The four guns and the gloved first-person hands are original models built in Blender for this game. `blender/build.py` models them from Python (receivers, rails, M-LOK handguards, muzzle devices, optics, magazines, bolts, and hands posed on the grip and handguard), bakes procedural materials into PBR maps (base colour, normal, and occlusion/roughness/metal) and exports GLB files to `models/`. Each gun keeps its parts separate so reloads, bolt cycling and the menu's assembly preview still move real pieces. `src/ext/47-glb.js` loads them; the older Quaternius-based guns and code-built hands stay as a fallback while they stream in. `blender/vit_campus.py` builds the campus (`models/vit_campus.glb` plus its names, trees and spawns in `models/vit_campus.json`) from the OpenStreetMap extract in `blender/vit_campus_osm.json`; `src/ext/38-vit.js` loads it. Game code added on top of the bundle lives in `src/ext/` (see its README).

## Features

### Gameplay
- **Endless survival.** Drone waves grow larger and meaner as night falls over the map.
- **Three enemy types**, each with its own behaviour:
  - **Scouts** strafe around you and are hard to pin down.
  - **Heavies** fire controlled bursts.
  - **Kamikazes**, with yellow eyes, dive straight at you.
- **Line-of-sight AI.** Drones have to see you to shoot, so walls and crates are real cover.
- **Two weapons.** An assault rifle with a holographic sight, and a scoped sniper rifle.
- **Movement.** Sprint, crouch, slide out of a sprint, and slide-jump to carry momentum.
- **Ammo crates** around the outpost to resupply between fights.
- **Medals** for skill shots: Double Kill, Triple Kill, Fury Kill, Longshot and Slide Kill.
- **Team Battle.** Ember vs Tide, friends against friends, first team to 20. Rifle headshots deal double damage and the sniper kills in one shot.
- **Lumen Rush.** A jetpack free-for-all against 3, 5 or 7 bot pilots in the Lantern Spire, a vertical arena of floating light platforms around a beacon tower. Your lumen pack burns stored light: hold `Space` in the air to fly and it refills when you let go. Guns spawn in glowing crates, TWIN crates let you dual-wield, OVERBURN gives endless fuel, `V` is a melee strike, and respawns take 3 seconds. First to 15 kills, or the most kills after 5 minutes. Runs anywhere, including GitHub Pages.

### Feel and presentation
- Weapon sway, recoil, muzzle flash and tracers.
- Hit markers, kill markers and a directional damage indicator.
- A radar, a kill feed and a scoreboard.
- A flashlight for when the light runs out.
- Optional screen shake and aim assist, toggled from the menu.
- Graphics quality presets for slower machines.

### Rendering
- Instanced, wind-blown grass across the whole map.
- Bloom, SMAA anti-aliasing, tone mapping and vignette through `postprocessing`.
- Dusk lighting and exponential distance fog that sell the time of day.

## Controls

| Input | Action |
| --- | --- |
| `W` `A` `S` `D` | Move |
| Mouse | Look and aim |
| Left click (hold) | Fire |
| Right click | Aim down sights / scope |
| `Shift` | Sprint |
| `Space` | Jump (slide-jump while sliding) |
| `Space` (hold, in the air) | Jetpack (Lumen Rush) |
| `V` / middle click | Melee strike (Lumen Rush) |
| `C` / `Ctrl` | Crouch, slide while sprinting |
| `R` | Reload |
| `F` | Flashlight |
| `1` / `2` / `Q` | Rifle / sniper / swap |
| `Tab` | Scoreboard |
| `Esc` | Pause |

## Tech stack

| Area | Technology |
| --- | --- |
| Rendering | [three.js](https://threejs.org) on WebGL 2 |
| Post-processing | [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing): bloom, SMAA, tone mapping, vignette |
| Collision | three.js `Octree` with a `Capsule` player controller |
| Enemy AI | [Yuka](https://github.com/Mugen87/yuka) steering and perception, informed by Mugen87's *Dive* |
| Foliage | GPU instanced grass with vertex-shader wind |
| Audio | Procedural sound effects with the Web Audio API |
| Multiplayer | Shared rooms through Claude's artifact room capability |
| Build | [esbuild](https://esbuild.github.io), one ES module bundle (`game.js`) |
| Testing | [Playwright](https://playwright.dev) headless smoke test on every deploy |
| Hosting | GitHub Pages via GitHub Actions |

## Architecture

```
index.html          Menu, HUD, pause and game-over screens (HTML + CSS overlays)
  └─ game.js        esbuild bundle: three.js scene, game loop, input, AI, audio, netcode
       ├─ World      Terrain, outpost, pine forest, instanced grass, dusk lighting, fog
       ├─ Player     Capsule against the octree: walk, sprint, crouch, slide, jump
       ├─ Weapons    Rifle and sniper: hitscan, recoil, sway, ADS, reloads, ammo
       ├─ Drones     Yuka vehicles with scout, heavy and kamikaze behaviours
       ├─ Waves      Spawning, difficulty ramp, crates, scoring, medals
       ├─ HUD        Radar canvas, vitals, ammo, kill feed, scoreboard, hit markers
       └─ Net        Team Battle rooms, player sync and team scores
```

The game loop runs on `requestAnimationFrame`. Each frame it reads input, steps physics against the octree, updates the Yuka entity manager, resolves hits, then renders through the post-processing composer. The HUD is plain DOM layered over the canvas, which keeps text crisp and costs very little.

## Project structure

```
.
├── index.html                  Game page
├── game.js                     Bundled game (three.js, postprocessing, yuka)
├── 404.html                    Themed not-found page
├── favicon.svg
├── scripts/
│   ├── build-site.mjs          Stages the deployable files into _site/
│   └── smoke.mjs               Boots the built game in headless Chromium
├── docs/screenshots/           README images
└── .github/workflows/pages.yml Build, test and deploy pipeline
```

## Getting started

You need [Node.js](https://nodejs.org) 18 or newer and a browser with WebGL 2, such as current Chrome, Edge or Firefox.

```bash
git clone https://github.com/sudarsan2507-hue/Last_Ligth.git
cd Last_Ligth

npm start          # play locally at http://localhost:8080
npm run build      # stage the site into _site/
npm test           # boot the built game in headless Chromium (needs Playwright)
```

To run the smoke test locally, install Playwright first with `npm install --no-save playwright && npx playwright install chromium`.

## Deployment

Every push to `main` runs [`.github/workflows/pages.yml`](.github/workflows/pages.yml):

1. **Build.** `npm run build` copies only the files the game needs into `_site/`.
2. **Test.** `npm test` serves `_site/` and checks that the game boots in headless Chromium with no page errors.
3. **Deploy.** The site is uploaded as a Pages artifact and published.

Deploys are queued, so two quick pushes never race. In the repository settings, Pages must use **GitHub Actions** as its source.

## Browser support

| Browser | Status |
| --- | --- |
| Chrome / Edge (desktop) | Supported |
| Firefox (desktop) | Supported |
| Safari 17+ (macOS) | Should work, since it has WebGL 2 |
| Mobile | Not supported, because the game needs a mouse and keyboard |

If WebGL 2 is not available, the page tells you so instead of showing a black screen.

> **Note:** Team Battle uses Claude's shared room service, so it only works on the Claude-hosted version of the game. Survival is fully playable on GitHub Pages.

## Credits

**Design and development:** [sudarsan2507-hue](https://github.com/sudarsan2507-hue)

**Libraries**
- [three.js](https://github.com/mrdoob/three.js) by mrdoob and contributors (MIT)
- [postprocessing](https://github.com/pmndrs/postprocessing) by pmndrs (Zlib)
- [Yuka](https://github.com/Mugen87/yuka) by Mugen87 (MIT), with the [Dive](https://github.com/Mugen87/dive) demo as a reference for drone AI
- Grass technique inspired by [al-ro](https://github.com/al-ro)'s instanced grass work
- [Rajdhani](https://fonts.google.com/specimen/Rajdhani) typeface by Indian Type Foundry (OFL)

**Art**
- Guns, gloved hands and sleeves: original models made in [Blender](https://www.blender.org) for Last Ligth (scripts in `blender/`, baked textures in `models/`), released with the game under Apache 2.0.
- Fallback gun models: [Ultimate Gun Pack](https://quaternius.com/packs/ultimategun.html) by [Quaternius](https://quaternius.com), released under [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/). Sources in `assets/models/quaternius-guns/`.

- VIT Chennai campus layout: map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors, available under the [Open Database License](https://opendatacommons.org/licenses/odbl/). Twelve buildings missing from OpenStreetMap were traced from Esri World Imagery. The campus model itself was made in Blender for this game.
- Ground textures: forest_leaves_04, gravel_concrete, snow_02 and aerial_sand from [Poly Haven](https://polyhaven.com) (CC0), resized to 512 px in `tex/`.

**Tooling**
- [Blender](https://www.blender.org) 5.3 (run headless through the `bpy` Python module) for modelling and texture baking
- [esbuild](https://esbuild.github.io) for bundling and [Playwright](https://playwright.dev) for headless playtests
- Gameplay, feel, AI and camera work were guided by the *awesome-gamedev-agent-skills* set (fps-shooter, game-feel, game-ai, camera-systems, threejs-scene-setup, threejs-materials-lighting)
- Bug hunts with *Claude-BugHunter* (hunt-business-logic, hunt-dom)
- Trailer made with HyperFrames and GSAP and exported with ffmpeg

## License

Released under the [Apache License 2.0](LICENSE).
