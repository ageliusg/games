# Agelius Games Hub

A unified arcade portal and collection of browser games crafted with pure HTML5 Canvas, Vanilla ES6 JavaScript, Web Audio API synthesis, and mathematical simulation engines by Agelius.

🌐 **Live Arcade:** [https://games.ageliusg.tech](https://games.ageliusg.tech)

---

## 🕹️ Quick Start

Simply open the central hub in your browser:
```bash
open index.html
```

Or run any specific title directly:
```bash
# PitchCore: Deep Football Manager
open football-manager/football-manager.html

# Playlog Grid: DOOH Dispatcher
open playlog-grid/playlog-grid.html

# Overdrive: Block Clearer
open overdrive/overdrive.html

# LifeLines: The +Age Simulator
open lifelines/lifelines.html
```

---

## 🎮 Catalog

| Game | Directory | Description |
| :--- | :--- | :--- |
| **PitchCore: Deep Football Manager** | [`football-manager/`](file:///Users/ageliusg/Desktop/Antigravity/Games/football-manager/football-manager.html) | Ultra-deep, mathematically rigorous football management simulation. Features Box-Muller Gaussian player universes, Pareto club economies, 5x5 spatial tactics with dynamic role drift (Inverted Wing-Backs, Mezzalas), discrete 20s tick match duels, and 2D spatial xG shot maps. |
| **Playlog Grid: DOOH Dispatcher** | [`playlog-grid/`](file:///Users/ageliusg/Desktop/Antigravity/Games/playlog-grid/playlog-grid.html) | Network telemetry & dispatch casual simulation inspired by *Mini Metro*. Fulfill screen demands, route video packets, resolve firmware incidents, and choose shift upgrades. |
| **Overdrive: Block Clearer** | [`overdrive/`](file:///Users/ageliusg/Desktop/Antigravity/Games/overdrive/overdrive.html) | Kinetic 8x8 spatial polyomino block puzzle featuring dual-axis clears, screen shake, explosion particles, and harmonic synthesizer chords. |
| **LifeLines: The +Age Simulator** | [`lifelines/`](file:///Users/ageliusg/Desktop/Antigravity/Games/lifelines/lifelines.html) | Text-based life simulation engine with a central "+ Age" button, dynamic vitals, career ladders, relationships, real estate, stocks, prison breaks, ribbons, and generational dynasties. |
| **Apex Sim: 3D Racing** | [`apex-sim/`](file:///Users/ageliusg/Desktop/Antigravity/Games/apex-sim/apex-sim.html) | 3D WebGL (Three.js) racing simulator with manual 6-speed gear ratio tuning, tire temperature and wear modeling, fuel burn, pit stops, AI grid competitors, level-gated car upgrades, and driver skills. |
| **Moto Apex: 3D GP Bikes** | [`moto-apex/`](file:///Users/ageliusg/Desktop/Antigravity/Games/moto-apex/moto-apex.html) | 3D WebGL (Three.js) MotoGP simulator with lean-angle physics, rider hang-off and tuck aero, toggleable Riding Assist vs Pro lowside/highside physics, TC/AW/EB electronics, Sprint/GP modes, and desktop + mobile touch controls. |
| **Ricochet Rogue** | [`ricochet-rogue/`](file:///Users/ageliusg/Desktop/Antigravity/Games/ricochet-rogue/ricochet-rogue.html) | Turn-based physics brick-breaker deckbuilder with 8 special balls, 8 hook-driven relics, bombs, lasers, armored bricks, seeded runs, and a 3-boss progression ending with The Monolith at Wave 30. |
| **PJL Jaga: Pos JPL 412** | [`pjl-jaga/`](file:///Users/ageliusg/Desktop/Antigravity/Games/pjl-jaga/pjl-jaga.html) | First-person 3D Indonesian railway crossing guard simulator (Three.js + Web Audio) with Semboyan 55 genta codes, Semboyan 21 & wheel-spark inspections, functional shift gear, PLN blackouts, manual cranking, stuck becak, ambulance priority, Pak Ogah, and stubborn terobos riders. |

---

## 📁 Project Structure

```
Games/
├── index.html            # Unified Arcade Hub & Game Selector (4 Cabinet Slots)
├── README.md             # Workspace Documentation
├── football-manager/     # PitchCore: Football Management Simulation (Standalone Build)
│   ├── football-manager.html # App Entry Point & Dev Harness
│   └── assets/           # Bundled CSS, JS & Assets
├── src/                  # PitchCore TypeScript Simulation Core & UI Engine
│   ├── engine/           # Math (PRNG, Gaussian), Generator, Tactics, Match Core
│   ├── types/            # Strict TypeScript Interfaces
│   └── ui/               # React Developer Testing Harness & Shot Maps
├── playlog-grid/         # Playlog Grid DOOH Dispatcher
│   ├── playlog-grid.html # Game Interface
│   ├── game.js           # 60fps Canvas Loop & Network Engine
│   ├── audio.js          # Procedural Web Audio Synthesizer
│   ├── style.css         # Cyberpunk NOC Theme
│   └── logo-playlog.png  # Playlog Brand Asset
├── overdrive/            # Overdrive Block Clearer
│   └── overdrive.html    # Self-contained Canvas Game
└── lifelines/            # LifeLines: The +Age Simulator
    ├── lifelines.html    # Mobile-First Life Sim Interface & Modals
    ├── game.js           # +Age Engine, Career Tracks & Dynasty Mechanics
    ├── data.js           # World Database (Careers, Real Estate, Dilemmas)
    ├── audio.js          # Procedural Web Audio Sound Synthesis
    └── style.css         # Modern Glassmorphic Theme & Vitals Gauges
```

---

## ⚽ PitchCore Engine Verification & Development

To test the headless simulation core, execute benchmarks, or rebuild:

```bash
# Run determinism and 100-match headless benchmark test (<1.5s)
npm test

# Type check TypeScript codebase
npm run typecheck

# Rebuild the standalone production package into football-manager/
npm run build
```
