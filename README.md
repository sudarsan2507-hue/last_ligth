# Last Light

A first-person shooter that runs in the browser. Survive endless drone waves at a ruined outpost in a foggy forest at dusk, with an assault rifle, a scoped sniper, a flashlight and a radar.

**Play it:** https://sudarsan2507-hue.github.io/Last_Ligth/

Built with [three.js](https://threejs.org) (octree and capsule collision), [pmndrs/postprocessing](https://github.com/pmndrs/postprocessing) for bloom, [yuka](https://github.com/Mugen87/yuka) for drone AI, instanced wind-blown grass, all bundled with esbuild into a single `game.js`.

## Controls

| Key | Action |
| --- | --- |
| WASD | Move |
| Mouse | Look and aim |
| Left click (hold) | Fire |
| Right click | Aim down sights |
| Shift | Sprint |
| Space | Jump |
| C / Ctrl | Crouch, slide while sprinting |
| R | Reload |
| F | Flashlight |
| 1 / 2 / Q | Rifle / sniper |
| Tab | Scoreboard |
| Esc | Pause |

Scouts strafe, heavies fire bursts and yellow-eyed kamikazes dive at you. Drones need line of sight, so walls are cover.

Team Battle (Ember vs Tide) uses Claude's shared room service, so it only works on the Claude-hosted page. Survival works everywhere.

## Run locally

```bash
npm start          # serves the game on http://localhost:8080
npm run build      # stages the site into _site/
npm test           # boots the built game in headless Chromium
```

The game needs a browser with WebGL 2 (current Chrome, Edge or Firefox).

## Deploy

Every push to `main` runs `.github/workflows/pages.yml`, which builds the site, smoke tests it and publishes it to GitHub Pages. In the repository settings, Pages must use **GitHub Actions** as its source.
