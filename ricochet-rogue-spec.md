# Ricochet Rogue: Build Specification

A browser-first brick-breaker deckbuilder (ricochet roguelite) built for the Agelius Games Hub (`games.ageliusg.tech`). Inspired by *Ballionaire*, *Peglin*, and classic numbered brick breakers.

## 1. Core Concept

- **Genre:** Turn-based physics brick breaker with roguelite drafting.
- **Session feel:** Aim one volley, release, watch cascading collisions and synergies clear the board, then draft one upgrade before the next row descends.
- **Primary goal:** Personal fun and experimentation with absurd physics synergies and tactile arcade feedback.
- **Target devices:** Desktop browser (mouse + keyboard) and mobile portrait (one-thumb drag/aim).

## 2. Folder & Stack Convention

Match the existing zero-build vanilla architecture used by `playlog-grid/` and `lifelines/`:

```text
ricochet-rogue/
├── ricochet-rogue.html   # Entry point, canvas stage, HUD overlays, draft modal
├── style.css             # Responsive layout, WCAG AA contrast, focus states
├── data.js               # Ball definitions, relic definitions, brick types, wave rules
├── audio.js              # Procedural Web Audio synthesizer (pitch-climbing hits, chimes, booms)
├── engine.js             # Fixed-timestep physics, swept/substepped collisions, hook resolver
└── game.js               # Game loop, canvas renderer, input controller, UI state machine
```

- Pure HTML5 Canvas, Vanilla ES6 modules/scripts, Web Audio API.
- Zero external runtime dependencies or build steps.
- Save high score, best wave, and unlocked codex entries in `localStorage` with safe fallback if storage is blocked.

## 3. Core Gameplay Loop

1. **Aim:** Drag (or move pointer) from the launch point to preview a crisp ricochet trajectory showing the first bounce off walls or bricks. Cancel aim by dragging back below the launch line (or right-click / `Escape`).
2. **Launch volley:** Fire the player's current queue of balls at a short staggered interval (`~55ms` apart) along the chosen angle.
3. **Physics resolution:** Balls bounce off the left, right, and top walls, bricks, and bumpers. Each hit deals damage, triggers ball/relic/brick hooks, spawns particles, and increments the volley combo counter.
4. **Return:** Balls leaving the bottom edge settle at the bottom; the first ball to return sets the next round's launch X position.
5. **Fast-forward & Recall:** After a volley runs for 4 seconds, offer a `2x` speed toggle (and `Space` hotkey) plus a `Recall` button after 10 seconds so slow bounces never stall the player.
6. **Advance:** Every surviving brick shifts down one row. If any brick reaches the danger line, the run ends.
7. **Draft (every 2 waves, or on clearing a Boss/Elite wave):** Pause and present 3 randomized choices (new special ball, ball upgrade, or passive relic). Allow 1 free reroll per run (or earned via clearing a full board).
8. **Wave spawn:** Spawn the next row using escalating HP scaling and special brick weights. Clearing the entire board awards a **Full Clear Bonus** (extra draft reroll or +1 max HP/shield charge).

## 4. Physics Invariants (Must Enforce)

These invariants prevent the most common brick-breaker bugs:

- **Fixed timestep:** Run simulation at `dt = 1 / 120` (accumulated from `requestAnimationFrame` with clamped frame delta `<= 0.05s`).
- **Substepped collision:** Substep each ball when speed * dt exceeds `0.4 * ballRadius` so fast balls never tunnel through thin bricks or corners.
- **Logical coordinate space:** Use a fixed virtual board (for example, `7 columns`, `9 rows`, logical width `420`, logical height `640`) scaled sharply to device pixel ratio (`window.devicePixelRatio`) so gameplay is identical on desktop and mobile.
- **Horizontal loop guard:** If `Math.abs(vy) < minVy` (at least `12%` of ball speed) after a bounce, nudge `vy` downward slightly (preserving total speed) so balls never bounce horizontally forever.
- **Corner deflection stability:** Use circle-vs-AABB closest-point normal resolution; only flip the axis of penetration and push the ball out by overlap + epsilon (`0.01`) to stop double-hit sticking.
- **Determinism:** Use a seeded PRNG (for example, Mulberry32) for wave generation and draft rolls so bugs can be reproduced by seed.

## 5. Content Spec (`data.js`)

### Special Balls (Player Deck / Volley Queue)
The player starts with `5` Standard balls. Drafted balls append to the volley queue and can be upgraded (`Lv 1 -> Lv 3`) or ordered.

| Ball | Role | Mechanic |
| :--- | :--- | :--- |
| **Standard** | Baseline | 1x damage, reliable bounce. |
| **Splitter** | Swarm | On its 3rd brick hit per volley, spawns 2 temporary mini-balls (0.5x damage). |
| **Piercer** | Line breaker | Passes straight through a brick when its hit deals lethal damage (max 2 pierces per volley). |
| **Spark** | Chain AoE | Deals 50% splash damage to one random orthogonally adjacent brick on every hit. |
| **Heavy** | Boss killer | Moves 20% slower, deals 2.5x damage, heavy screen shake and hitstop on impact. |
| **Magnet** | Control | Curves gently toward the nearest low-HP brick after each wall bounce. |
| **Catalyst** | Combo fuel | Does 0.5x direct damage, but marks hit bricks so all other hits on them deal +50% damage this volley. |
| **Echo** | Late-volley spike | Copies the damage bonus accumulated by the current volley combo. |

### Passive Relics (Hook-Driven Modifiers)
Attach relics to clean lifecycle events: `onVolleyStart`, `onWallBounce`, `onBrickHit`, `onBrickBreak`, `onBallReturn`, `onWaveClear`.

| Relic | Hook | Effect |
| :--- | :--- | :--- |
| **Static Edges** | `onWallBounce` | Each wall bounce adds +10% damage to that ball for the current volley (capped at +100%). |
| **Chain Fuse** | `onBrickBreak` | Breaking a brick damages its left and right neighbors by 15% of its max HP. |
| **Overclock** | `onVolleyStart` | First 3 balls fired move 25% faster and deal +1 base damage. |
| **Bumper Tax** | `onBrickHit` | Every 15th total hit in a volley spawns a temporary bonus Standard ball at the launch point. |
| **Shatter Shield** | `onWaveClear` | Full board clear grants 1 Emergency Barrier (saves you once when a brick hits the danger line). |
| **Sharp Angles** | `onBrickHit` | Corner hits deal 2x damage with a distinct metallic ping. |
| **Afterburner** | `onBrickBreak` | Breaking 3+ bricks with a single ball triggers a mini shockwave pulse around that ball. |
| **Compound Interest** | `onVolleyStart` | If you ended the last volley with 100+ combo hits, add +1 base damage to every ball this wave. |

### Brick & Tile Types

- **Standard block:** Rounded square/bevel with bold readable HP number; color shifts smoothly with remaining HP ratio (high contrast text always verified against WCAG AA).
- **Steel block (Armored):** Takes 1 less damage per hit (minimum 1) until cracked at 50% HP.
- **Bomb block:** Explodes in a 3x3 area when broken, chaining into other bombs with staggered `45ms` delays.
- **Laser row / column block:** Fires a glowing beam across its row or column when broken, dealing scaling damage to every brick in the line.
- **Bumper (Pin):** Circular high-restitution pin that does not break; adds bounce chaos and increases combo count / triggers `onWallBounce`-like energy.
- **Splitter node:** Hits split the striking ball into 2 copies (once per ball per volley, capped at a safe max live ball count such as `120` to keep 60fps smooth).
- **Boss / Elite block:** Occupies a `2x1` or `2x2` footprint every 10 waves; breaking it guarantees an upgraded draft pick.

## 6. Visual, Juice & Audio Direction

- **Visual identity:** Crisp industrial-arcade tabletop (warm dark slate board `#14181F`, matte off-white/chalk typography `#F2EFE9`, sharp high-contrast brick palette using 2 to 3 core hues plus 1 hot accent for bombs/crits). Avoid generic purple/cyan AI gradients and excessive blur/glassmorphism.
- **Typography:** Bold tabular numerals (`font-variant-numeric: tabular-nums`) on bricks and HUD counters so numbers never jitter when changing.
- **Game feel / juice:**
  - Micro hitstop (`15-25ms` local visual freeze) on Bomb, Laser, and Heavy crits.
  - Proportional screen shake (small on normal break, sharper on bomb/boss break).
  - Brick squash/flash on hit (brief white overlay + scale bounce back).
  - Floating damage popups for crits/marks (throttled/pooled so massive volleys stay readable and fast).
  - Debris particles matching the broken brick's color.
  - Volley counter and live combo multiplier visibly pulsing as hits climb.
- **Procedural audio (`audio.js`):**
  - Pentatonic pitch-climbing tick on consecutive hits within a volley (resets per volley, pitch caps nicely so it never screeches).
  - Distinct low thud for Heavy ball, crisp metallic ring for Steel/Corner crit, filtered noise burst for Bomb, sweeping synth for Laser, warm chord arpeggio on Draft / Full Clear.
  - Visible Mute toggle button (`M` hotkey). Unlock `AudioContext` on first user gesture.

## 7. UI, Controls & Accessibility

- **Layout:** Full-viewport centered game canvas with minimal top bar (Wave, Score, Combo, Mute, Pause) and bottom bar (Ball queue preview strip, Speed `1x/2x`, Recall, Active Relic chips).
- **Controls:**
  - Desktop: Pointer drag or aim + click to fire; `Space` toggles speed boost during volley; `R` recalls when available; `M` mutes; `Escape` cancels aim or closes modals.
  - Mobile: Touch drag anywhere on the canvas to aim (offset slightly upward so the finger does not hide the trajectory line); minimum `44px` tap targets on all buttons.
- **Required UI states:**
  - Title overlay with `Play` button and best wave/score (only shown if real saved data exists).
  - Playing state (aiming vs volley running).
  - Draft modal (3 distinct cards showing icon, name, rarity/level, concise mechanic text, plus reroll button if available).
  - Pause modal (Resume, Restart, Sound toggle).
  - Game over screen (Wave reached, Total damage, Best combo, Run seed, `Play Again` button).
  - Keyboard focus ring visible on every interactive control; `prefers-reduced-motion` reduces shake and particle density.

## 8. One-Day Phased Build Plan

1. **Milestone 1 (Core Physics & Loop):** Build `ricochet-rogue.html`, `style.css`, `engine.js`, and `game.js` with logical board scaling, aiming trajectory preview, substepped bouncing, numbered bricks descending each turn, fast-forward/recall, and game-over detection. Verify no tunneling and no horizontal infinite loops.
2. **Milestone 2 (Deckbuilder Core):** Create `data.js` and wire up the hook bus (`onVolleyStart`, `onWallBounce`, `onBrickHit`, `onBrickBreak`, `onWaveClear`). Implement all 8 special balls, 8 relics, special bricks (Bomb, Laser, Steel, Bumper, Splitter), Boss waves, and the 3-choice Draft modal.
3. **Milestone 3 (Audio & Juice):** Add `audio.js` procedural synthesis, hitstop, screen shake, brick hit flash, debris particles, floating crit numbers, and live ball-queue preview. Tune mobile touch ergonomics so aiming feels effortless with one thumb.
4. **Milestone 4 (Hub Integration & Verification):**
   - Test on both desktop viewport and mobile portrait viewport (390px width).
   - Confirm zero console errors, clean keyboard navigation, working Pause/Restart/Mute/Recall/Speed toggles, and persistent `localStorage`.
   - Cap simultaneous balls (`MAX_BALLS = 120`) and particles (`MAX_PARTICLES = 250`) so late-game synergy builds hold 60fps.
   - Add a cabinet slot link in `index.html` and entry in `README.md`.

## 9. Copy-Paste Starter Prompt for New Conversation

```text
Read /Users/ageliusg/Desktop/Antigravity/Games/ricochet-rogue-spec.md and build Ricochet Rogue inside /Users/ageliusg/Desktop/Antigravity/Games/ricochet-rogue/ following all milestones in order. Keep it zero-build vanilla ES6 + HTML5 Canvas + procedural Web Audio matching the existing games in this repo. After building, verify desktop and mobile layouts, test core physics edge cases (no tunneling, no horizontal loops, recall/speed controls), and report what you verified.
```
