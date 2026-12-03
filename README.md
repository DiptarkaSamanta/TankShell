# TankShell — 8-Player Destructible Artillery Arena

**GitHub Repository:** https://github.com/DiptarkaSamanta/TankShell

![TankShell Mid-Fight](public/assets/mid-fight.jpg)

A **ShellShock Live**–inspired 2D turn-based artillery tank battle game built with **HTML5 Canvas**, **ES Modules**, and a zero-dependency **Node.js HTTP + WebSocket** server. Battle with up to **8 players and AI bots** across **23 themed destructible maps** (plus a live **Custom Map Designer**) and **65 unique weapons** with match budgets, live hover attack previews, cursor-anchored zoom, and fuel-based tank movement.

---

## Features

- **Up to 8 Combatants (Humans & AI Bots)**
  - Play solo vs. bots, local hot-seat with friends, or **Online / LAN WebSocket rooms** via 4-letter room codes.
  - Supports **Free-For-All** and **Teams (Alpha vs Bravo)** modes, plus `Easy`, `Medium`, and `Hard` AI bots that compute ballistic trajectories around wind and terrain.
- **Match Money & Armory Budget System**
  - Configure equal **Starting Money (`$500` – `$5000+`)** and **Max Weapons per Tank (`1–10`)** right below the Combatants list.
  - Some core weapons (`Shot`, `Splitter`, `Roller`, `One-Bounce`, `Grenade`, `Tunneler`, `Builder`, `Rain`, `Stone`, `Jumper`) are **FREE (`$0`)**, while heavier & legendary weapons have tiered prices (`$75` – `$850`).
  - Choose from 4 loadout modes:
    - **Shop / Buy Within Money**: Hand-pick up to 10 weapons per player inside the Armory Shop.
    - **Auto-Pick (High Effective + Max $)**: Automatically equips the highest-effectiveness weapons within the budget.
    - **Random Loadout (Within $)**: Randomizes up to 10 weapons within the money cap.
    - **All 65 Weapons (Free)**: Full sandbox access to every weapon.
- **65 Weapons with Hover Attack Animations**
  - Categories: `Ballistic`, `Multi-Shot`, `Splitter & Breaker`, `Bounce & Roll`, `Flares & Strikes`, `Terrain & Drill`, `Straight & Energy`, and `Signature & Heavy` (`Nuke`, `Mega-Nuke`, `Cluster Nuke`, `3D-Bomb`, `Black Hole`, `Orbital Laser`, `Seagull`, `Railgun`, `Chain Lightning`, `Sawblade`, `2012`, `EMP Blast`, and more).
  - Hovering over any weapon in the Weapon Armory plays a **live animated attack preview** showing its exact trajectory and impact effect.
- **23 Built-In Maps + Custom Map Designer**
  - Categories: `Classic`, `Cave` (`Crystal Cave`, `Magma Cavern`), `Space` (`Asteroid Belt`, `Orbital Station`), `Jungle` (`Jungle Canopy`, `Ancient Ruins`), `Obstacles` (`Bunker Pillars`, `Maze Barriers`), `City` (`Cyber City`, `Metro Skyline`), `Battlefield` (`Trench Warfare`, `No Man's Land`, `Fortress Siege`), and `Random` (`Generated`).
  - **Custom Map Designer**: Generate custom styles, toggle floating bridges & **Random Objects**, sculpt/carve terrain directly with your brush, save named maps into **Temporary / Saved Custom Maps**, and delete custom maps anytime.
- **Cursor-Anchored Zoom, Pan & Fuel Movement**
  - Scroll mouse wheel to zoom in/out (`100%–300%`) directly at your cursor, right/middle-drag to pan, or toggle auto-follow.
  - Drive forward/backward (`A`/`D`, `←`/`→`, or HUD buttons) using per-turn **Fuel** (`100/100`) and grab parachute Supply Crates (`+HP`, `+Shield`, `+Fuel`, or rare weapons).

---

## Quick Start

### Windows (One-Click)
1. Install [Node.js 18+](https://nodejs.org/).
2. Double-click **`play.bat`** — it starts the server and opens `http://localhost:3000` in your browser automatically.

### Command Line (Windows / macOS / Linux)
```bash
git clone https://github.com/DiptarkaSamanta/TankShell.git
cd TankShell
npm start
```
Then open **`http://localhost:3000`** in your browser. No `npm install` is required (zero external dependencies).

---

## Controls

| Action | Control |
|---|---|
| **Aim Angle & Power** | Click & drag around your tank (or use `W`/`S` and `[`/`]` or HUD sliders) |
| **Move Tank (Forward / Back)** | Hold `A` / `D` (or `←` / `→`) or hold `◀ BACK (A)` / `FWD (D) ▶` |
| **Open Weapon Armory** | Press `Q` or click the Weapon button |
| **Fire Weapon** | Press `Space` / `Enter` or click **FIRE!** |
| **Zoom In / Out at Cursor** | Mouse Wheel (or top-right `+` / `−` / `100%` buttons) |
| **Pan Camera (When Zoomed)** | Right-click or Middle-click drag |

---

## Running Tests

```bash
npm test
```

Runs the Node test suite (`tests/game.test.js`) covering all 23 maps, custom map generation, 8-player turn rotation & AI planning, all 65 weapons firing & resolving, budget loadout auto-picking, bedrock containment, and fuel movement.

---

## License

[MIT](LICENSE)
