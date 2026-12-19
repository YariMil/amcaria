# Amcaria: Campaign Game Design Document

## 1. Overview and design pillars

Amcaria is a browser strategy game in the style of The New Campaign Trail: you found a party around two swing demographics, win a factional primary, then fight a 147-electoral-vote general election against an opposition generated to counter your coalition. The doc is written so each section can be turned directly into code, and Section 14 breaks the build into steps we can do one at a time.

**The setting.** Amcaria is a coastal republic of 18 states in 8 regions. It has 147 electoral votes and 74 wins. The economy is the main battleground (trade, industry, energy, technology). Security, social programs and one big foreign policy question add texture without relying on divisive hot-button topics. I read "cost" in your note as "coast"; the map is built around a coast.

**Design pillars**

1. **Your party is the puzzle.** Choosing two key demographics gives flat bonuses and locks four founding stances. Every later decision is shaped by what you committed to on day one.
2. **States move because people move.** There are no hand-set state leans. Each state is a mix of 12 demographics, so a policy card, ad, or event that moves a group moves every state where that group lives.
3. **Every resource is a trade-off.** Funds, staff hours (action points) and credibility are all scarce. Ads, field offices, visits, research and attack ads compete for them.
4. **Replayable by construction.** There are 66 possible key-demographic pairs, a fresh swing profile each run, a platform drafted from cards, and an opposition built from your choices.
5. **Readable at a glance, deep on inspection.** The main screen is a tile map plus polls. Every number can be traced to a cause in a state or demographic panel.

**Core loop in one view**

1. Create the party and candidate (Section 6).
2. Run a five-contest factional primary against two intra-party rivals (Section 7).
3. At the convention, pick a running mate and campaign manager. The opposition is then generated from your final platform (Sections 6 and 7).
4. Play 12 general-election weeks: answer questions and events, spend funds and staff hours, draft policy cards, and watch polls (Sections 8 to 10).
5. Face two debates, then election night, then a post-game breakdown and epilogue (Section 11).

**Decisions made so far**

| Topic | Decision |
| --- | --- |
| Election system | Electoral College style, winner-take-all states, 147 EV, 74 to win |
| World size | 18 states, 8 regions, 12 demographics |
| World flavor | Blend of occupational and regional blocs; economy first, with national security and social policy |
| Replayability | Fixed states and geography; swing profile shifted procedurally each run |
| Opposition | Counter-coalition, tuned to a competitiveness target |
| Campaign structure | Two stages: factional primary, then general election |
| Platform building | Policy cards you draft; key demographics add flat bonuses and lock founding stances |
| Spending | TV and digital ads, field offices and turnout, candidate visits and rallies, opposition research and attack ads |
| Content | Tagged authored pool of questions and events, drawn dynamically, plus debates |
| Tone | Serious core with occasional dark humor |
| Presentation | Interactive state map with polling, election night reveal, post-game breakdown |
| Version 1 extras | Difficulty levels, ending and epilogue screens (no sound, mobile layout is a stretch goal) |
| Tech | React and Vite front end on Cloudflare (one Worker serves the app and the API), with D1 for saves, leaderboards and anonymous stats |

**Out of scope for v1:** other scenario packs (the "Fault Lines" values world is a later scenario), daily challenges, multiplayer, sound, split electoral votes, and server-side anti-cheat.

## 2. Technical architecture

The game is a single-page React app served by one Cloudflare Worker. The whole codebase is TypeScript. All game rules live in framework-free TypeScript that runs unchanged in the browser, in Node tests and inside the Worker, and Cloudflare D1 (SQLite) holds player data (saves, leaderboard, anonymous stats).

**Front-end decision: React with Vite, not plain HTML.** The game has about 23 screens, several drawers and panels, and many numbers derived from one state object, and React redraws exactly the parts of the screen that depend on a changed value. Plain HTML would mean hand-writing that update logic, which is where bugs pile up as screens multiply. React does not touch the rules: the simulation stays plain TypeScript with no framework imports, so tests, the balance harness and the Worker never load React. The build step costs nothing extra on Cloudflare, since it runs Vite for you on every deploy. If bundle size ever matters, Preact is a near drop-in replacement.

**Hosting decision: one Worker with static assets.** Cloudflare now recommends Workers with static assets for new projects, and Pages remains supported ([Cloudflare blog](https://blog.cloudflare.com/full-stack-development-on-cloudflare-workers/)). One Worker project serves the built game files and the `/api/*` routes, so there is a single deploy and no cross-origin setup ([static assets docs](https://developers.cloudflare.com/workers/static-assets/)).

**Stack**

| Layer | Choice | Reason |
| --- | --- | --- |
| Language | TypeScript everywhere (game logic, UI, Worker, tools and tests), `strict` mode on, no `any` | One set of types for `GameState`, content records and API payloads, shared by the browser and the Worker; mistakes are caught by `npm run build` instead of in play |
| UI | React with Vite (`.tsx` components) | Declarative screens that redraw from state; large ecosystem |
| UI state | One serializable `GameState` in a small external store (a plain module with subscribe), read by React with `useSyncExternalStore` | Keeps React out of the rules; saves, replays and tests are trivial |
| Game logic | Framework-free TypeScript modules in `src/game` | Shared by the browser, Node tests and the Worker |
| Map and charts | Inline SVG drawn by React components | Crisp at any size, easy to style and animate |
| Randomness | Seeded PRNG (mulberry32) stored in the state | Same seed and same actions give the same result |
| Content | JSON files in `src/data`, bundled into the app, each record kind described by a TypeScript type and checked by the content validator | Add cards and events without touching code |
| Hosting | Cloudflare Workers with static assets | One deploy serves the app and the API |
| API | Worker routes under `/api/*` (a small router such as Hono, or hand-rolled) | Every database access is validated server-side |
| Database | Cloudflare D1 (SQLite) | Saves, leaderboard, anonymous stats |
| Sessions | Anonymous session cookie issued by the Worker; optional Google sign-in that links to the same user | Zero-friction start; saves survive an upgrade |
| Abuse protection | Cloudflare Turnstile and rate limiting | Cuts bot writes to the leaderboard |
| Tooling | Wrangler CLI, `@cloudflare/vite-plugin` for local dev, `wrangler types` to generate the Worker's binding types, `tsx` to run the Node scripts in `tools/`, Git-connected builds from GitHub | Local D1 and Worker run together; typed `env.DB`; deploys on every push |
| Tests | Vitest for everything: game logic in Vitest's Node environment (no DOM), the Worker with `@cloudflare/vitest-pool-workers`, UI with a DOM environment | Runs TypeScript through the same Vite pipeline as the app; game logic still has no DOM or Worker dependency |

**Rules the code must follow**

1. `src/game` (sim, ai, content, core) never imports React, browser APIs, `src/ui`, `src/api` or `worker/`. It takes state in and returns state out. The Worker and the tests import it directly.
2. Every player decision is an action object appended to `state.log`. Replaying the log from the seed reproduces the run exactly.
3. All tunable numbers live in `src/data/params.json`, not in code. Section 10 lists the starting values.
4. State carries `schemaVersion`. Loading an older save runs migrations in `src/game/core/migrate.ts`.
5. A saved state must stay under 100 KB. D1 allows 2 MB per row ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)), so there is headroom, but small saves load and sync fast. Store only changes from the initial data, not copies of content tables.
6. Content files are validated by a Node script (`tools/validate.ts`) that checks ids, tags, ranges and that every referenced id exists.
7. React components stay thin: they read state, show it and dispatch actions. No game math lives in a component.
8. The Worker never trusts the browser: every API write is validated in `worker/validate.ts` for types, ranges and sizes.
9. Types are the contract. `GameState` and its parts live in `src/game/core/types.ts`, content record types in `src/game/content/types.ts`, and API request and response types in `src/api/types.ts`, which the Worker imports as types only. TypeScript runs in `strict` mode and `any` is not used: data from JSON files, saves or the network enters as `unknown` and becomes a typed value only after a validator checks it.

**Folder layout**

```text
/                      repository root
  wrangler.jsonc       Worker, static assets and the D1 binding
  vite.config.ts       React plus the Cloudflare Vite plugin
  vitest.config.ts     test environments (Node for game logic, Workers pool, DOM for UI)
  tsconfig.json        strict mode; project references for app, Worker and tools
  worker-configuration.d.ts   generated by `wrangler types`, never edited by hand
  package.json
  index.html
  /migrations          0001_init.sql, 0002_*.sql
  /src
    /game              framework-free; shared by browser, Worker and tests
      /core            types.ts (GameState), rng.ts, store.ts, migrate.ts, ids.ts
      /sim             support.ts, turnout.ts, ads.ts, field.ts, visits.ts,
                       debate.ts, primary.ts, election.ts, resolve.ts, score.ts
      /ai              opposition.ts, solver.ts, rivals.ts, bots.ts
      /content         types.ts (record types), events.ts (selection), cards.ts, staff.ts
    /data              params.json, regions.json, states.json, demographics.json,
                       issues.json, cards.json, events.json, backstories.json,
                       staff.json, names.json, epilogues.json, commentary.json
    /ui                main.tsx, App.tsx, /screens, /components, /map, /charts, /hooks
    /api               types.ts (shared with the Worker), client.ts, session.ts, saves.ts,
                       leaderboard.ts, stats.ts
    /css               base.css, map.css, panels.css, themes.css
  /worker              index.ts (router), session.ts, saves.ts, leaderboard.ts,
                       stats.ts, validate.ts
  /tools               validate.ts, balance.ts (run with `tsx`)
  /test                *.test.ts
```

**Worker configuration** (`wrangler.jsonc`, starting point; confirm option names against the current Wrangler docs when scaffolding in Step 0). With the Cloudflare Vite plugin the assets directory is filled in for you. Secrets (`SESSION_SECRET`, `TURNSTILE_SECRET`, `GOOGLE_CLIENT_SECRET`) are set with `wrangler secret put`, never committed.

```json
{
  "name": "amcaria",
  "main": "worker/index.ts",
  "compatibility_date": "2026-12-01",
  "assets": {
    "directory": "./dist",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "d1_databases": [
    { "binding": "DB", "database_name": "amcaria", "database_id": "<created by wrangler>" }
  ],
  "vars": { "GAME_VERSION": "1.0.0" }
}
```

The `run_worker_first` setting sends only `/api/*` requests to the Worker code; every other path is served straight from the built game files, with unknown paths falling back to `index.html`.

**GameState sketch** (fields the sim needs; UI-only fields omitted). This is the shape a save takes as JSON; the `GameState` type in `src/game/core/types.ts` is the source of truth, with string unions for fields like `stage` and `difficulty` and `Record<StateId, ...>` maps for the per-state tables.

```json
{
  "schemaVersion": 1,
  "seed": "k3x9-77aa",
  "rngState": 123456789,
  "difficulty": "normal",
  "stage": "primary | convention | general | election | done",
  "week": 1,
  "world": {
    "shares": { "<stateId>": { "<demId>": 0.0 } },
    "mood": { "<stateId>": 0.0 },
    "salience": { "<issueId>": 1.0 }
  },
  "player": {
    "party": { "name": "", "color": "", "slogan": "", "keyDems": ["", ""] },
    "candidate": { "stats": {}, "backstory": "", "homeState": "" },
    "runningMate": null, "manager": null,
    "platform": { "<issueId>": { "pos": 0, "clarity": 0.6, "cardId": null, "locked": false } },
    "funds": 0, "ap": 0, "credibility": 70, "momentum": 0, "unity": 70,
    "field": { "<stateId>": 0 },
    "adPressure": { "<stateId>": { "<demId>": 0.0 } },
    "research": [ ]
  },
  "opponent": { "same shape as player, plus aiProfile": "" },
  "primary": { "rivals": [ ], "delegates": { }, "contest": 0 },
  "polls": { "history": [ ] },
  "flags": { },
  "seenEvents": [ ],
  "log": [ ]
}
```

**Module responsibilities**

| Module | Does | Takes in | Gives back |
| --- | --- | --- | --- |
| `sim/support.ts` | Computes support per demographic and state | state | per-state vote shares and margins |
| `sim/turnout.ts` | Computes turnout by demographic and state | state | turnout table |
| `sim/election.ts` | Tallies votes and electoral votes | state | results object |
| `ai/opposition.ts` | Builds the opposition from the player's choices | state | opponent object |
| `ai/solver.ts` | Local search that tunes the opposition for competitiveness | state, target margin | adjusted opponent and swing profile |
| `content/events.ts` | Picks the week's questions and events | state | event ids |
| `ai/bots.ts` | Plays full games for balance testing | params | result summaries |

## 3. The world of Amcaria

Amcaria has 8 regions and 18 states worth 147 electoral votes (74 to win), with each region built around one economic story that creates its own swing conflict.

**Regions**

| Id | Region | States | Economic story | Swing conflict |
| --- | --- | --- | --- | --- |
| NA | New Amland | Andilan, Seamarsh, Connoly Bay | Ports, trade, finance, professional services; the capital metro is Andilan | Open trade versus dock and shipping jobs |
| CL | Copper Lane | Coppervein, Redmond | Interior mines and smelting | Mine output versus safety and green transition |
| FR | Factory Row | Haventill, Autrogan, Kettleman | Heavy industry that is losing ground to automation and a rising tech sector | Protect factory jobs versus welcome automation |
| SV | Southstar Valley | Ludomia, Solonia | Tech corridor and universities | Innovation and energy transition versus the cost of living |
| WP | Whitegrain Plains | Harlan, Millonia | Farming and ranching, export crops | Export access versus regional autonomy and taxes |
| CC | Corvana Corridor | New Corvana, Alabaska | Cross-border trade, customs, security; many veterans | Border commerce versus security spending |
| LA | Lillypearl Archipelago | Isaac's Isles, Cullen Cove | Tourism and fishing; storm exposure | Autonomy and conservation versus tourism growth |
| DM | Dunn Mountains | Northmoor, Sandraska | Energy and resource extraction | Extraction jobs versus the transition |

**States** (EV = electoral votes; Media = ad cost index; Tile = starting column,row on the tile map)

| Id | State | Region | EV | Media | Tile | Local hooks for events |
| --- | --- | --- | --- | --- | --- | --- |
| andilan | Andilan | NA | 16 | 1.5 | 5,1 | Capital metro, port expansion, housing costs |
| seamarsh | Seamarsh | NA | 9 | 1.1 | 5,2 | Shipping strikes, harbor dredging, cruise ships |
| connoly\_bay | Connoly Bay | NA | 7 | 1.2 | 5,3 | Retiree suburbs, coastal flooding, banks |
| coppervein | Coppervein | CL | 11 | 0.9 | 2,1 | Mining prices, smelter emissions |
| redmond | Redmond | CL | 7 | 0.8 | 3,1 | Mine safety, company towns |
| haventill | Haventill | FR | 8 | 0.9 | 1,0 | Aging steel mills, retraining programs |
| autrogan | Autrogan | FR | 14 | 1.3 | 2,0 | Auto plants, a robotics factory deal |
| kettleman | Kettleman | FR | 10 | 1.0 | 3,0 | Union halls, a data-center proposal |
| ludomia | Ludomia | SV | 6 | 1.1 | 4,0 | Startup incubators, rent spikes |
| solonia | Solonia | SV | 12 | 1.4 | 5,0 | Research universities, chip fabs, student debt |
| harlan | Harlan | WP | 5 | 0.7 | 2,2 | Drought, irrigation rights |
| millonia | Millonia | WP | 9 | 0.8 | 3,2 | Grain exports, rail freight rates |
| new\_corvana | New Corvana | CC | 8 | 1.0 | 2,3 | Customs delays, base closure rumors |
| alabaska | Alabaska | CC | 6 | 0.8 | 3,3 | Border security, cross-border commuters |
| isaacs\_isles | Isaac's Isles | LA | 4 | 1.0 | 6,4 | Resorts, reef protection, hurricanes |
| cullen\_cove | Cullen Cove | LA | 4 | 0.9 | 7,4 | Fishing quotas, ferry service |
| northmoor | Northmoor | DM | 6 | 0.8 | 0,1 | Gas fields, wind-farm proposals |
| sandraska | Sandraska | DM | 5 | 0.7 | 0,2 | Mining leases, dam repairs |

The 18 values sum to 147 electoral votes.

**Map.** For v1, use a tile-grid cartogram (one equal-sized tile per state, labeled with its EV) on an 8-column by 5-row grid. It avoids drawing real geography, scales to any screen, and stays readable when small states matter. Tile positions are in the table above. Decorative empty tiles at (4,1), (4,2), (4,3) are water ("Lake Aster" and "Marrow Bay") and the Corvana Corridor touches the southern edge (the neighboring country, Corvania). Region borders are drawn as thicker lines, and the player can toggle a region color overlay.

**Region adjacency** (used for ad and visit spillover in Section 8): DM–FR, DM–CL, DM–WP, FR–CL, FR–SV, SV–NA, CL–WP, CL–NA, WP–CC, WP–NA, CC–NA, NA–LA, CC–LA.

**Foreign setting** (used by the foreign policy thread in Section 5)

| Name | Role |
| --- | --- |
| Corvania | Large southern neighbor and main trading partner, across the Corvana Corridor |
| Aldermark | Young overseas democracy under pressure from a larger power |
| Karsh Federation | The distant power pressuring Aldermark; neither villain nor friend in the text, just a rival |

**The current government.** Amcaria is governed by the opposition party, the one generated at the convention (Section 6), and that government is moderately popular. There is no incumbency: the sim has no incumbent bonus or penalty, and neither candidate is the sitting leader. During the campaign the government acts as a caretaker that keeps the country stable. It handles crises in the background and never acts against the player's interests, even though it belongs to the other party.

What this means for content:

- The player is a candidate, not the government. Answers are statements, pledges ("if elected, my government will...") and campaign actions such as visits. They never change policy, borders or budgets directly.
- News items may say what the government did, but only as steadying background (asking for calm, sending relief). Government actions have no effect in the sim and are never a hidden attack on the player.
- The opposition is generated at the convention, so primary and convention items say "the government" without naming its party. From G1 on, items use the opposition party's name.

## 4. Demographics

There are 12 demographic blocs; each state is a mix of all 12 whose shares sum to 100%, and each bloc has its own turnout, persuadability, ideal positions on the nine issues (Section 5), and a perk if you choose it as a key demographic.

**The 12 blocs**

| Id | Bloc | Who they are | Base turnout (t0) | Volatility (v) | Key-demographic perk (on top of the standard bonus) |
| --- | --- | --- | --- | --- | --- |
| vet | Veterans | Former service members and military families | 0.72 | 0.8 | Start with +8 credibility; defense cards cost 1 less research action point |
| sbo | Small Business Owners | Shopkeepers, contractors, family firms | 0.66 | 1.0 | +$0.25M weekly small-donor income |
| lbo | Large Business Owners | Executives, big employers, finance, shipping | 0.70 | 0.7 | +$0.60M weekly donations, but the opposition's attack ads against you are 20% stronger |
| far | Farmers and Ranchers | Crop and livestock operators, ag co-ops | 0.68 | 0.8 | Field offices cost 30% less |
| erw | Energy and Resource Workers | Miners, drillers, line crews, loggers | 0.58 | 0.9 | Field offices in Copper Lane and Dunn Mountains states start at level 1 |
| ind | Industrial Workers | Factory, dock and trades labor, often unionized | 0.60 | 1.1 | Field offices raise turnout 25% more |
| fsh | Island Fishers | Fishing crews, boat operators, processors (also found in Seamarsh) | 0.55 | 1.0 | Visits to states with 6 or fewer electoral votes are 50% stronger |
| yth | Urban Youth | Under-30 city residents, students, renters | 0.42 | 1.2 | +1 staff hour (action point) each week from volunteers |
| tec | Tech and Professionals | Engineers, researchers, designers, lawyers, analysts | 0.62 | 1.0 | Digital ads 25% more effective; research finishes 1 week sooner |
| srv | Service and Tourism Workers | Hospitality, retail, care and gig workers | 0.50 | 1.2 | Rallies cost 40% less funds |
| ret | Retirees | Pension households of all backgrounds | 0.78 | 0.7 | On election day, undecided voters break 2 points more toward you |
| sub | Suburban Families | Homeowning households with children | 0.65 | 1.3 | Positive event effects are 20% stronger |

The four most persuadable blocs are Suburban Families, Urban Youth, Service and Tourism Workers, and Industrial Workers. They are the main "swing demographics" that drive swing states.

**Standard key-demographic bonus** (applies to both of the player's key blocs, and to the opposition's two key blocs): +8 support points in every state (the Core Bloc Bonus, Section 10), ads aimed at that bloc cost 15% less, and the bloc's top two issues become locked founding planks (Section 6).

**Ideal positions.** Each cell is the bloc's ideal position on that issue, from -100 to +100 (axis labels in Section 5). The last column is the bloc's top three issues in order of importance, which sets issue weights (rule below the table).

| Id | trade | taxes | labor | energy | tech | defense | social | federal | foreign | Top 3 issues |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| vet | -10 | -20 | 0 | -20 | 0 | 80 | 30 | 40 | 10 | defense, social, foreign |
| sbo | 20 | -60 | -40 | -10 | 30 | 10 | -30 | -30 | 0 | taxes, labor, federal |
| lbo | 80 | -70 | -70 | -20 | 70 | 20 | -60 | 0 | 50 | taxes, trade, labor |
| far | 10 | -30 | -20 | -30 | -10 | 20 | -10 | -50 | -20 | trade, federal, taxes |
| erw | -20 | -10 | 30 | -80 | -30 | 20 | 10 | -30 | -10 | energy, labor, tech |
| ind | -70 | 20 | 70 | -20 | -60 | 20 | 40 | 10 | -20 | trade, labor, tech |
| fsh | 0 | -10 | 10 | 40 | -10 | 30 | 20 | -60 | 30 | energy, federal, foreign |
| yth | 30 | 50 | 50 | 80 | 60 | -40 | 70 | 20 | 40 | social, energy, taxes |
| tec | 60 | 10 | -10 | 50 | 90 | -10 | 30 | 20 | 50 | tech, trade, energy |
| srv | 30 | 10 | 40 | 20 | -10 | 0 | 40 | 0 | 20 | labor, social, taxes |
| ret | 0 | -10 | 0 | -10 | -20 | 30 | 80 | 20 | 0 | social, taxes, defense |
| sub | 20 | -10 | 10 | 10 | 20 | 10 | 40 | 10 | 10 | taxes, social, tech |

**Issue weight rule.** For each bloc, the top issue has weight 0.28, the second 0.20, the third 0.14, and each of the other six 0.0633 (so the nine weights sum to 1.00). Events can temporarily raise one issue's weight for everyone (Section 9); after a change the bloc's weights are renormalized to sum to 1.

**Starting population shares (%)** by state; each row sums to 100. These are the baseline before the swing profile below is applied.

| State | vet | sbo | lbo | far | erw | ind | fsh | yth | tec | srv | ret | sub |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| andilan | 4 | 9 | 6 | 0 | 1 | 6 | 2 | 18 | 16 | 15 | 9 | 14 |
| seamarsh | 7 | 10 | 4 | 1 | 3 | 13 | 8 | 11 | 7 | 16 | 10 | 10 |
| connoly\_bay | 6 | 11 | 8 | 1 | 1 | 5 | 3 | 9 | 12 | 11 | 14 | 19 |
| coppervein | 8 | 9 | 3 | 2 | 22 | 20 | 0 | 6 | 2 | 9 | 12 | 7 |
| redmond | 9 | 8 | 2 | 4 | 28 | 14 | 0 | 5 | 1 | 8 | 14 | 7 |
| haventill | 8 | 8 | 3 | 2 | 6 | 25 | 1 | 7 | 4 | 12 | 14 | 10 |
| autrogan | 6 | 8 | 5 | 1 | 3 | 28 | 0 | 8 | 8 | 12 | 11 | 10 |
| kettleman | 7 | 9 | 3 | 2 | 4 | 27 | 0 | 7 | 5 | 12 | 14 | 10 |
| ludomia | 4 | 10 | 4 | 2 | 2 | 9 | 0 | 16 | 20 | 12 | 8 | 13 |
| solonia | 3 | 8 | 6 | 0 | 1 | 5 | 0 | 20 | 27 | 11 | 6 | 13 |
| harlan | 9 | 10 | 2 | 32 | 6 | 4 | 0 | 4 | 2 | 8 | 16 | 7 |
| millonia | 8 | 10 | 3 | 24 | 5 | 7 | 0 | 5 | 3 | 9 | 14 | 12 |
| new\_corvana | 14 | 14 | 4 | 8 | 5 | 8 | 0 | 8 | 3 | 12 | 12 | 12 |
| alabaska | 16 | 13 | 3 | 11 | 8 | 6 | 0 | 7 | 2 | 11 | 13 | 10 |
| isaacs\_isles | 5 | 12 | 3 | 2 | 1 | 3 | 20 | 9 | 4 | 28 | 10 | 3 |
| cullen\_cove | 4 | 13 | 4 | 3 | 1 | 2 | 24 | 8 | 3 | 27 | 9 | 2 |
| northmoor | 8 | 9 | 5 | 6 | 27 | 10 | 0 | 5 | 3 | 8 | 10 | 9 |
| sandraska | 9 | 8 | 4 | 8 | 31 | 8 | 0 | 4 | 2 | 8 | 11 | 7 |

Electorate size for the popular vote is `EV x 250,000` eligible voters per state (so 36.75 million nationally).

**Procedural swing profile** (generated once at the start of each run, seeded, before the opposition is built)

1. **Share jitter.** For each state and bloc, multiply the baseline share by `exp(e)` where `e ~ Normal(0, 0.12)` clamped to +/-0.25. Renormalize each state to sum to 1. A bloc's share can drift by roughly 10 to 25 percent but is never removed.
2. **State mood.** Draw `m_s ~ Normal(0, 2.0)` clamped to +/-4 for each state. This is a small fixed local effect added to the player's margin in that state (positive helps the player's party).
3. **Issue salience tilt.** Draw one multiplier per issue from `Uniform(0.85, 1.15)`, applied to every bloc's weight for that issue and then renormalized. This changes which issues matter most this run.
4. **Swing guarantee.** After the opposition is generated (Section 6), the solver nudges the state moods until, with neither side spending, 6 to 9 states have a margin within 4 points and at least 3 more are within 4 to 8 points. If it cannot, it re-draws the profile.

## 5. Issues, stances and policy cards

A party's platform is a position from -100 to +100 on each of nine issues, set first by founding planks and sliders and then deepened by researching and drafting policy cards.

**The nine issues.** Every pole is a real trade-off that reasonable people disagree on, not a culture-war flashpoint. Content writers should keep to economic, security, regional and social-program framings and avoid hot-button topics.

| Id | Issue | -100 pole | +100 pole |
| --- | --- | --- | --- |
| trade | Trade and markets | Protect domestic industry (tariffs, quotas) | Open markets and free trade |
| taxes | Taxes and public investment | Low taxes, lean government | Higher taxes, large public investment |
| labor | Labor and regulation | Flexible markets, light regulation | Strong worker protections and regulation |
| energy | Energy and resources | Maximize extraction | Rapid green transition |
| tech | Technology and automation | Protect jobs, restrain automation | Accelerate innovation and automation |
| defense | Defense and security | Restrained, smaller military | Strong, well-funded military |
| social | Social programs | Market-based, personal responsibility | Expansive public health, pension and education programs |
| federal | Federal power | Regional autonomy | Strong national standards |
| foreign | Global engagement | Isolation: Amcaria first | Global advocate for democracy |

**Clarity.** Voters judge the position they believe you hold, not the one you intend. Each issue has a clarity value, and the perceived position is `position x clarity`. A vague position is treated as more moderate.

| Source of the position | Clarity |
| --- | --- |
| Slider chosen at party creation (soft position) | 0.60 |
| Founding plank (locked by a key demographic) | 0.90 |
| Outline card | 0.80 |
| Plan card | 0.90 |
| Signature card | 1.00 |

**Founding planks and sliders.** Each key demographic locks its top two issues at its ideal position (the table in Section 4). Those four issues start as locked founding planks (clarity 0.90). If both key blocs lock the same issue and their positions differ by more than 60 points, it is a contested plank: the player chooses a side, the other bloc loses 4 enthusiasm points for the rest of the run (a coalition tension penalty), and the issue stays locked. The remaining issues (usually 5, more if planks overlap) start as sliders in steps of 10.

**The research ladder** turns a soft position into a credible one. Costs are for the player; the opposition AI uses the same costs.

| Step | Cost | Time | Requires | Limit |
| --- | --- | --- | --- | --- |
| Outline | 1 action point, $0.3M | 1 week | Nothing | One per issue |
| Plan | 2 action points, $0.8M | 2 weeks | Outline on that issue | One per issue |
| Signature | 3 action points, $1.5M | 3 weeks | Plan on that issue | At most 2 Signature cards at once |

The player can have at most 2 research items running at once. The Tech and Professionals perk shortens each by 1 week (minimum 1 week), and the Veterans perk lowers the action point cost of defense cards by 1.

**Drafting.** When an Outline finishes, the player drafts: the game shows 3 policy cards for that issue and the player keeps one. The 3 are the card closest to the current position plus 2 others, with at least one on each side of 0 if available. Plan and Signature steps do not redraft; they deepen the same policy and let the player pick one of two riders (small perks) for that tier. Locked founding planks can be deepened but their position cannot change.

**Changing your mind.** Replacing a card with a different position lowers credibility by `abs(change in position) / 10` (maximum 15), resets that issue to Outline clarity, and removes the old card's resonance. Positions only move through cards; events can lock in a position change only if the player picks that answer and has no stronger card on the issue.

**Redrafting.** Every issue that holds a card (Outline, Plan or Signature, but not a locked founding plank) has a Redraft button on the research screen. Redrafting costs 2 action points and no funds, uses no research slot, and opens the draft screen at once, during the action phase: 3 cards for that issue, chosen the same way as an Outline draft but never including the card already held. The 2 AP are spent when the draft opens. The player may keep the current card instead, at no credibility cost. Keeping a card at a different position applies the change-of-mind rule above. If a research step is running on the issue when it is redrafted, that step is cancelled and its funds are not refunded.

**Card library.** The v1 target is 54 policy cards (9 issues x 6 positions at -80, -50, -20, +20, +50, +80), each with Outline, Plan and Signature text, plus 12 wildcard cards unlocked by events. Card record:

```json
{
  "id": "trade_p80_open_seas",
  "issue": "trade",
  "pos": 80,
  "name": "Open Seas Compact",
  "blurb": "Sign a trade compact with every coastal democracy and drop all tariffs within five years.",
  "resonance": { "lbo": 2.0, "tec": 1.5, "far": 1.0, "ind": -2.5, "fsh": -0.5 },
  "tiers": {
    "outline":   { "text": "A broad vision for a no-tariff coast." },
    "plan":      { "text": "A phased schedule with worker transition funds.",
                   "riders": [
                     { "id": "transition_fund", "text": "Adds a displaced-worker fund", "resonanceDelta": { "ind": 1.0 } },
                     { "id": "export_bank", "text": "Adds export credit for small firms", "resonanceDelta": { "sbo": 1.0, "far": 0.5 } } ] },
    "signature": { "text": "Your name is attached to the Compact.",
                   "riders": [ ] }
  },
  "synergy": ["social_p20_retraining"],
  "conflict": ["trade_m80_fortress_steel", "labor_p80_union_charter"],
  "tags": ["trade", "economy"], "legacy": { "win": "The Compact opens every harbor.", "loss": "The Compact outlives the campaign." },
  "cost": { "outlineAP": 1 }
}
```

Card rules:

- **Resonance** is an extra support bonus (in points, Section 10) for each listed bloc, on top of the position distance. It is scaled by tier: Outline x1.0, Plan x1.5, Signature x2.0, and rider deltas are added after scaling.
- **Synergy:** each synergy pair both in the platform at Plan or higher gives +1 enthusiasm to the blocs both cards resonate positively with.
- **Conflict:** adopting a card that conflicts with one already in the platform costs 5 credibility and adds a Mixed Message flag, which raises gaffe chance by 5 percentage points.

**Foreign policy: the flagship thread.** Global engagement is the issue where the player decides whether Amcaria is a global advocate for democracy or stays home. It gets its own card line, a scripted crisis, and a debate.

| Position | Card name | In plain terms |
| --- | --- | --- |
| -80 | Amcaria Alone | Leave alliances, end foreign aid, bring everyone home |
| -50 | Fortress Republic | Keep trade ties only; no foreign deployments |
| -20 | Quiet Neutrality | Humanitarian aid only; stay out of foreign disputes |
| +20 | Prudent Partner | Keep alliances and conditional aid |
| +50 | Democracy Compact | Lead coalitions, sanction aggressors, fund democratic allies |
| +80 | Beacon Republic | Active support and forward presence wherever democracy is threatened |

Blocs split on it: Large Business Owners (+50), Tech and Professionals (+50), Urban Youth (+40) and Island Fishers (+30) lean toward engagement, while Industrial Workers (-20), Farmers and Ranchers (-20) and Energy and Resource Workers (-10) lean toward staying home. Veterans (+10) care more about how forces are used than the headline. The **Aldermark Crisis** is a 3-beat chained event in the general election (Section 9) where the player's stance is tested, ending with an outcome that depends on both parties' positions and the player's answers.

## 6. Party creation and the opposition

The player builds a party in five steps; when the primary ends, the game generates an opposition that counters that party's coalition and platform and is tuned so the race starts close.

**Party creator steps**

1. **Identity.** Party name, color (12-swatch palette), slogan (free text with 6 presets) and symbol (8 icons). Cosmetic only, but shown on the map, ballots and results.
2. **Key demographics.** Pick exactly 2 of the 12 blocs. The screen previews each pick: a heat strip of the states where it is strongest, its perk (Section 4), the two issues it will lock, and a warning if the two picks lock the same issue on opposite sides (a contested plank, Section 5).
3. **Founding ideology.** The locked planks are shown first, then sliders (-100 to +100, steps of 10) for every other issue, each with the blocs that like and dislike each end. Slider positions have clarity 0.60.
4. **Candidate and campaign manager.** Spend points on candidate stats, pick a backstory, then hire one campaign manager (tables below).
5. **Review and found the party.** Shows a summary, a "coalition math" estimate of the electoral votes where the two key blocs are strong, and a seed field (random by default, editable so players can replay a world).

**Candidate stats.** Four stats, each starting at 3, with 8 points to distribute (each stat at most 8, total 20).

| Stat | What it does |
| --- | --- |
| Charisma | +3% ad and rally effectiveness per point above 3; debate delivery score |
| Policy knowledge | Each research step costs $0.1M less per point above 3 (minimum $0.1M); debate substance score |
| Discipline | Gaffe chance on events and visits falls 1.5 points per point above 3 (base 12%); debate defense score |
| Donor appeal | +$0.1M weekly fundraising income per point above 3 |

**Backstories** (pick one; the home state gives +3 support points in that state and +1 in its region)

| Id | Backstory | Home state | Bonus | Liability |
| --- | --- | --- | --- | --- |
| decorated\_veteran | Decorated veteran | New Corvana | +3 with Veterans, +1 Discipline | -1 with Urban Youth |
| foundry\_foreman | Former foundry foreman | Autrogan | +3 with Industrial Workers, +1 with Energy and Resource Workers | -1 with Tech and Professionals |
| farm\_governor | Farm-raised governor | Millonia | +3 with Farmers and Ranchers, +1 with Retirees | -1 with Urban Youth |
| harbor\_prosecutor | Harbor prosecutor | Seamarsh | +2 with Suburban Families, +1 with Small Business Owners | -1 with Large Business Owners |
| startup\_founder | Startup founder | Solonia | +3 with Tech and Professionals, +1 with Small Business Owners and Urban Youth | -2 with Industrial Workers |
| island\_biologist | Island marine biologist | Isaac's Isles | +3 with Island Fishers, +1 with Urban Youth | -2 with Energy and Resource Workers |
| union\_organizer | Union organizer | Coppervein | +2 with Industrial Workers and Service and Tourism Workers | -3 with Large Business Owners |
| shipping\_heir | Shipping-fortune heir | Andilan | +3 with Large Business Owners, +1 with Small Business Owners | -2 with Industrial Workers, -5 starting credibility |

Bonuses and liabilities are support points applied nationwide to that bloc (Section 10, term `cand`).

**Campaign managers** (hire one at creation; each costs $0.1M per week)

| Manager | Passive |
| --- | --- |
| Data guru | Poll noise -30%; reveals one exact internal poll (state of your choice) each week |
| Rainmaker | +10% weekly income; fundraising events +20% |
| Field general | Field offices cost 20% less and finish 1 week sooner |
| Media strategist | Ads +10% effectiveness; attack-ad backlash -25% |
| Debate coach | +2 to all debate prep rolls; one free prep per debate |

**Running mate.** Chosen at the convention (Section 7), since the primary result decides who is available. Four candidates are generated; each has a home state (+2 there), appeal to two blocs (+2 each), one stat boost (+1), and one liability (a -1 with a bloc, or +5 points of gaffe chance). A defeated rival can appear as an option, which restores party unity. The running mate gives one surrogate visit a week at 50% strength.

**Opposition generation** (runs once, at the end of the convention, and uses the player's final platform and picks)

1. **Inputs.** The player's final platform positions with clarity, key blocs, candidate stats and backstory, manager, the swing profile, and the difficulty.
2. **Key blocs.** Run a neutral baseline (opposition at 0 on every issue, no spending). For each non-key bloc `d`, compute contested value `V(d) = sum over states of EV x share(d) x exp(-abs(margin) / 6)`, then score `V(d) x (1 - player hold on d)`, where player hold is how far the player's support among `d` is above 50%, clamped to 0 to 1. The opposition's two key blocs are the top two scores, with the rule that they may not both be mainly in the same region (more than 60% of their combined share in one region).
3. **Founding planks.** Lock the top two issues of each key bloc at its ideal position, same as the player.
4. **Starting platform.** For each unlocked issue, start at the opposite pole from the player if the player's perceived position is stronger than 30 in either direction, otherwise at the average ideal position of the opposition's key blocs. Add one random jitter of -10 to +10 (seeded).
5. **Solver** (`ai/solver.ts`). Run 300 iterations of local search with a cooling schedule. A move is one of: shift an unlocked issue by 10 or 20, swap one key bloc for the next best, or move one candidate stat point. A move is accepted if it reduces the cost `J = 2 x abs(popular margin - T_pop) + abs(EV - T_EV) / 10 + 3 x max(0, 55 - mean position gap)`, or with a decreasing probability if it does not. Targets depend on difficulty:

| Difficulty | Target popular margin (T\_pop, points, player minus opposition) | Target player EV (T\_EV) |
| --- | --- | --- |
| Easy | +2.0 | 82 |
| Normal | 0.0 | 73.5 |
| Hard | -2.0 | 65 |

6. **Distinctness rules.** The mean absolute position gap between the two platforms must be at least 55 points. The opposition must hold at least two issues on the opposite pole from the player's with a gap of 40 or more. Foreign policy must be at least 40 apart if achievable, so the flagship thread stays contested.
7. **Swing guarantee.** After the platform settles, nudge state moods (Section 4) until 6 to 9 states are within 4 points. If that fails, re-draw the swing profile and repeat from step 2.
8. **Cards and identity.** Assign each opposition position the nearest card: Signature on their key blocs' two issues, Plan on four others, Outline on the rest. Pick a party name (adjective + noun lists in `names.json`), a color that contrasts with the player's, a candidate, and a running mate built the same way as the player's.

**Opposition behavior during the general** (runs every week; same resources and costs as the player)

| Behavior | Rule |
| --- | --- |
| Income | Base income plus perks from its two key blocs, using the same perk table as the player |
| Ad buys | Rank states by `EV x max(0, 1 - abs(margin) / 8)`; buy in the top 4. In each, target the bloc with the largest `share x volatility x position advantage` |
| Field offices | Open in its top 5 swing states by week 3 |
| Visits | Up to 2 a week to the highest-value swing states |
| Research | Choose the issue where its position is closest to a large swing bloc; follow the same ladder |
| Attacks | If behind by more than 2 points nationally, attack with probability set by difficulty |
| Counter-programming (Hard only) | Spend 60% of the player's largest ad buy of the week in the same state |
| Events | Picks an answer weighted toward its platform and candidate stats; no player-visible randomness beyond that |

Difficulty settings control the weights of these behaviors (Section 11).

## 7. Campaign structure

A run has two stages: a five-contest factional primary (weeks P1 to P5) and a twelve-week general election (G1 to G12), and every week in both stages follows the same four-phase loop.

&#91;embedded content: campaign flow · primary, convention, general loop, election\]

The primary can end in a nomination, a brokered deal, or elimination; only a nominee reaches the general, where the same four-step week repeats twelve times.

**The weekly loop**

1. **Briefing.** Polls, standings, funds, action points, last week's results and the opposition's visible moves.
2. **Events.** One question (press or town-hall style, 3 to 4 answers) and one event (news-driven, 2 to 3 choices). Storyline beats take the event slot.
3. **Action phase.** Spend action points (AP) and funds on ads, field offices, visits and rallies, fundraising, research, and opposition work (Section 8). Players can end the phase early.
4. **Resolve.** The simulation runs (Section 10), polls update, the opposition acts, then the week advances.

**The primary**

The primary electorate is the party's own coalition. For each state and bloc, the primary weight is `share x affinity`, where affinity is `max(0.15, 1 - 1.4 x D)` and `D` is the bloc's distance to the player's platform (Section 10); key blocs get x1.5. Three candidates compete: the player and two intra-party rivals.

| Rival | Platform | Appeal |
| --- | --- | --- |
| Rival 1: the standard-bearer of key bloc 1 | On that bloc's top three issues, 20 points more extreme than the player; elsewhere the player's positions plus a random shift of up to 25 | +10 support with that bloc in every state |
| Rival 2: the standard-bearer of key bloc 2 | The same, for key bloc 2 | +10 with that bloc |
| Rival 3 (Hard only): the outsider | Half the player's position on every issue; strong with swing blocs | +10 with the two blocs most distant from your stances. |

Each contest uses the same support model as the general (Section 10), with candidate quality and faction appeal in place of party bonuses, and shares are computed with a softmax over the candidates' scores (temperature 12 points).

| Contest | Week | States | EV | Delegates |
| --- | --- | --- | --- | --- |
| 1 Opening Contest | P1 | Millonia, Isaac's Isles | 13 | 130 |
| 2 Highland Round | P2 | Northmoor, New Corvana, Ludomia | 20 | 200 |
| 3 Industrial Round | P3 | Coppervein, Redmond, Haventill, Kettleman | 36 | 360 |
| 4 Heartland Round | P4 | Harlan, Sandraska, Seamarsh, Alabaska, Cullen Cove | 29 | 290 |
| 5 Grand Tuesday | P5 | Andilan, Autrogan, Solonia, Connoly Bay | 49 | 490 |

Delegates are `10 x EV` per state (1,470 in all; 736 to win), allocated in proportion to vote share among candidates with at least 15% in that state. A primary debate is held in week P3.

**Primary resources.** Start with $6.0M, 4 AP a week (5 with the Urban Youth perk), and $0.5M weekly income. Attack ads against a rival cost 3 Party Unity points each; negative events can also cost Unity. Offices and research carry into the general.

**Party Unity** (0 to 100, start 70) measures how united the party is behind the player. It sets the convention bounce: momentum +`Unity / 10` at the start of the general, plus `$3M x Unity / 100` in convention donations.

**Dropouts and endorsements.** After contest 3, a rival with under 15% of all delegates awarded so far and negative momentum drops out and endorses the candidate whose platform is closest to theirs. If that is the player, the rival's key bloc gets +4 support for the player in the remaining contests and Unity rises 5.

**Primary outcomes after contest 5**

| Result | What happens |
| --- | --- |
| 736 or more delegates | The player is the nominee. |
| Top delegate count but under 736, at least 35% | **Brokered convention**: pick 2 of 3 demands from the largest rival: (a) adopt a card at their position (credibility cost applies); (b) make them the running mate; (c) give up $2M. Then the player is the nominee. |
| Not top, or under 25% of delegates at any point after contest 3 | **Eliminated.** The run ends with a primary-defeat epilogue and a partial score. |

**Convention** (one sequence of screens): review the final platform, choose a running mate (Section 6), see the opposition reveal (party name, candidate, key blocs, platform summary, with the opposition generated now, Section 6), then see the bounce summary and begin G1.

**General calendar.** Every week has a question and an event; the scheduled items below take the event slot or add one.

| Week | Scheduled item |
| --- | --- |
| G1 | Convention bounce applies; opposition reveal is visible in polls |
| G2 | Robotics Deal, beat 1 (Factory Row versus Southstar Valley) |
| G3 | Aldermark Crisis, beat 1 (foreign policy) |
| G4 | Redmond Collapse, beat 1 (mine safety) |
| G5 | **Debate 1: Economy and Industry**; Border Customs Dispute, beat 1 |
| G6 | Aldermark Crisis, beat 2; Robotics Deal, beat 2 |
| G7 | Redmond Collapse, beat 2 |
| G8 | Hurricane Marisol strikes the Lillypearl Archipelago |
| G9 | **Debate 2: The World Stage and Security**; Aldermark Crisis, beat 3 |
| G10 | Border Customs Dispute, beat 2; Robotics Deal, beat 3 |
| G11 | October Surprise slot: a random scandal, endorsement or shock drawn from the pool |
| G12 | Closing week: one event only; field offices x1.25, ads x0.8 (voters tune out) |

After G12 the election runs (Section 11). Players get 5 AP a week in the general (6 with the Urban Youth perk).

## 8. Resources and actions

The player manages three spendable resources (funds, action points, credibility) and two status meters (momentum, party unity), and every action trades one against another. All numbers here are starting values and live in `data/params.json`.

**Resources**

| Resource | Range | Start | Notes |
| --- | --- | --- | --- |
| Funds | $M, no cap | $6.0M in the primary; carries into the general, plus convention donations | Can't go negative; the player cannot queue what they cannot afford |
| Action points (AP) | Integer, resets each week | 4 per week in the primary, 5 in the general (+1 with the Urban Youth perk) | Unspent AP are lost |
| Credibility | 0 to 100 | 70 (backstory and perks adjust) | Moves with flip-flops, gaffes, backlash and honest answers; shifts support by `(credibility - 70) x 0.15` points everywhere |
| Momentum | -10 to +10 | 0 (plus the convention bounce) | Shifts support by `0.5 x momentum` points everywhere; decays 20% a week toward 0 |
| Party Unity | 0 to 100 | 70 | Primary only; sets the convention bounce (Section 7) |

**Weekly income** (in $M): `base + perks + 0.1 x (donor appeal - 3) + 0.05 x max(0, momentum)`, where base is $0.5M in the primary and $1.5M in the general. The campaign manager costs $0.1M a week.

**Actions.** Each action costs AP and funds and is queued in the Action Planner, which shows a projected effect range before the player confirms (the range is wider with a lower-quality poll feed). Actions can be undone until the phase ends.

| Action | AP | Funds | Effect | Limits and risks |
| --- | --- | --- | --- | --- |
| TV ad wave (state) | 1 | `(0.10 + 0.02 x EV) x media index` | Adds ad pressure in that state: +4.0 to every bloc, x1.8 for one targeted bloc and x0.8 for the rest | One wave per state a week; 10% of the pressure spills to other states in the same region |
| Digital campaign (national, one bloc) | 1 | $0.6M | Adds ad pressure +2.0 for the chosen bloc in every state | Tech and Professionals perk: x1.25 |
| Open or upgrade field office (state) | 1 | Open $0.25M; upgrade to level 2 $0.35M; level 3 $0.50M; upkeep $0.05M a week per office | Takes 2 weeks to open, 2 to reach level 2, 3 to reach level 3. Each level adds +3 points of turnout among your supporters and cuts opposition ad pressure there by 8% | Max level 3 per state |
| Visit (state) | 1 | $0.10M | Adds local buzz: +2.5 to every bloc in that state and +1.0 more for a targeted bloc; 25% of that spills to same-region states and 8% to adjacent regions; +0.3 momentum | A repeat visit to the same state within 3 weeks is x0.5; gaffe chance 12% |
| Rally (state) | 2 | $0.40M | Local buzz +4.5; +1.5 points of turnout in that state next week; +0.6 momentum | Needs a field office level 1 or more in the state; gaffe chance 6% |
| Donor dinner | 1 | None | Raises `$0.5M + $0.15M x (donor appeal - 3)` | Each dinner in the same week is worth 60% of the one before |
| Small-dollar drive | 1 | $0.1M | Raises `$0.3M x (1 + max(0, momentum) / 10)` | None |
| Research (Section 5) | 1 to 3 | $0.3M to $1.5M | Outline, Plan or Signature on one issue | At most 2 running at once; at most 2 Signature cards |
| Redraft (Section 5) | 2 | None | Opens a draft of 3 new cards for an issue that already holds a card; takes effect at once | Not on founding planks; keeping a card at a different position costs credibility (change-of-mind rule) |
| Opposition research | 1 | $0.30M | Reveals one hidden vulnerability of the opposing candidate (each candidate has 3) with 70% success | Can fail (30%); once all three are found, the action is unavailable |
| Attack ad (state or bloc) | 1 | Same cost as a TV wave | Cuts the opponent's support among the target bloc(s) by pressure-equivalent effect; if it uses a revealed vulnerability, x1.6 | Backlash chance 25% (10% if the attack uses a revealed vulnerability): -4 credibility and the attack's effect reversed at half strength for that bloc |
| Rapid response | 1 | $0.20M | After an opposition attack, halves its effect for that week | Only available the week it happens |

The Media strategist, Field general and Rainmaker managers (Section 6) adjust these costs and effects, as do the key demographic perks (Section 4). Perks and manager effects stack additively as percentages.

**Hidden vulnerabilities.** Each candidate (player and opposition) is generated with three vulnerabilities drawn from `vulnerabilities.json`, keyed to their backstory: for example *Old Interview*, *Business Deal*, *Campaign Finance*, *Tax Records*, *Voting Record*. A vulnerability can surface two ways: the opposition finds and uses it, or a random event week surfaces it (Section 9). The player sees only the vulnerabilities they have researched on the opponent, and a vague warning count of their own.

**Gaffes.** Any visit, rally or live event has a gaffe chance of `12% - 1.5% x (discipline - 3)`, plus 5 points if a Mixed Message flag is active. A gaffe costs -1 momentum, -3 credibility and -1 local buzz in the state, and shows a short, dark-humor news item.

**Typical weekly budget (general election).** About $1.5M of income plus $1.0M to $1.5M of fundraising, against roughly $3M of spending: two ad waves, one field office or upgrade, one visit, and one research or fundraising action. Players who spend freely early will run dry by G9, which is intended.

## 9. Questions, events and debates

Content comes from one tagged pool of hand-written questions and events; the game draws each week's items by weighting tags against the current situation, so no two runs see the same sequence. Five storylines add scripted, chained beats, and two debates act as set pieces.

**Item types**

| Kind | Slot | Shape |
| --- | --- | --- |
| `question` | One per week | A person or journalist asks something; 3 to 4 answers |
| `event` | One per week | A news item or crisis; 2 to 3 choices |
| `storyline` | Takes the event slot on its scheduled week (Section 7) | A beat in a three-beat chain; choices set flags that shape later beats |
| `surprise` | G11 only | A wildcard drawn from items tagged `special:surprise` |
| `debateRound` | Inside debates | A prompt on one issue; answers are approaches (see below) |
| `primary` | Primary weeks only | Intra-party questions and rival events |

**Item record**

```json
{
  "id": "q_ret_pension_001",
  "kind": "question",
  "stage": ["general"],
  "weeks": [2, 11],
  "tags": { "issues": ["social", "taxes"], "blocs": ["ret", "sub"], "regions": ["NA"], "states": ["connoly_bay"] },
  "requires": {
    "flagsAll": [], "flagsNone": ["pension_answered"],
    "keyBlocsAny": [], "cardIssue": null, "minCredibility": 0
  },
  "weight": 1.0,
  "speaker": "Marguerite Voss, retired shipping clerk, Connoly Bay",
  "prompt": "The pension fund I paid into for 41 years is $3 billion short. What will you do about it?",
  "answers": [
    { "id": "a", "text": "Guarantee every pension from the national budget.",
      "effects": [
        { "type": "support", "bloc": "ret", "value": 3.0, "scope": "nation" },
        { "type": "support", "bloc": "sbo", "value": -1.5, "scope": "nation" },
        { "type": "salience", "issue": "taxes", "mult": 1.1, "weeks": 3 },
        { "type": "flag", "set": "pension_answered" } ] },
    { "id": "b", "text": "Protect current retirees and phase in reforms for everyone else.",
      "effects": [
        { "type": "support", "bloc": "ret", "value": 1.0, "scope": "nation" },
        { "type": "support", "bloc": "sub", "value": 1.5, "scope": "nation" },
        { "type": "credibility", "value": 2 },
        { "type": "flag", "set": "pension_answered" } ] },
    { "id": "c", "text": "Those who saved poorly should have planned better.",
      "effects": [
        { "type": "support", "bloc": "ret", "value": -4.0, "scope": "nation" },
        { "type": "support", "bloc": "sbo", "value": 1.5, "scope": "nation" },
        { "type": "momentum", "value": -0.5 },
        { "type": "flag", "set": "pension_answered" } ] }
  ]
}
```

**Effect types**

| Type | Fields | What it does |
| --- | --- | --- |
| `support` | `bloc`, `value`, `scope` (`nation`, `region:<id>`, `state:<id>`), optional `side` (`player` default, or `opponent`) | Adds an event modifier to support among that bloc (Section 10, term `ev`); fades 10% a week unless `permanent: true` |
| `buzz` | `scope`, `value` | Adds local buzz in a state or region |
| `salience` | `issue`, `mult`, `weeks` | Multiplies that issue's weight for all blocs for a number of weeks, then renormalizes |
| `stance` | `issue`, `delta` | Shifts the player's position, only if no Plan or Signature card holds the issue; if it contradicts the platform by more than 30, credibility -`abs(delta) / 20` |
| `momentum`, `credibility`, `funds`, `ap`, `unity` | `value` | Adds to that resource (`ap` applies to next week) |
| `flag` | `set` or `clear` | Sets a story flag |
| `unlockCard` | `cardId` | Adds a wildcard card to the player's draft options |
| `revealVuln` | `who` | Reveals one hidden vulnerability |
| `schedule` | `eventId`, `inWeeks` | Queues a follow-up item |

Magnitudes, in support points per bloc: minor 0.5 to 1.5, standard 1.5 to 3, major 3 to 5 (rare). Each answer should help one group and cost another, and no answer should be obviously best; roughly one answer in four should cost credibility or momentum for a clear reason.

**Selection algorithm** (`content/events.ts`, runs at the start of each week with the seeded RNG)

1. Filter the pool to items whose stage, week range and `requires` match, excluding any in `seenEvents`.
2. If the week has a scheduled storyline beat or a queued follow-up, it takes the event slot. Otherwise draw an event from the filtered `event` items.
3. Weight each candidate: `weight x (1 + 0.5 x issueMatch + 0.6 x keyBlocMatch + 0.4 x swingStateMatch + 0.3 x fieldRegionMatch)`, where `issueMatch` is 1 if one of its issues is in the current top three by national salience, `keyBlocMatch` is 1 if it touches one of the player's key blocs, `swingStateMatch` is 1 if it names a state within 5 points, and `fieldRegionMatch` is 1 if the player has an office in its region. Multiply by 0.3 if its primary issue appeared in the last 2 weeks. Multiply by 1.5 if a coverage quota is behind (below).
4. Draw without replacement, seeded. Draw the question the same way from `question` items.
5. **Coverage quotas:** every issue should appear in at least one question by G8, and at least 5 of the 8 regions should get a local event by G10.
6. **Surprise (G11):** draw from `special:surprise` items, with weight x2 for items that hurt the party that leads the polls, to keep the finish close.

**Storylines** (each is a three-beat chain; answers set flags that change later beats)

| Storyline | Weeks | Beats and stakes |
| --- | --- | --- |
| Aldermark Crisis | G3, G6, G9 | 1: Karsh forces mass on Aldermark's border; reporters ask whether Amcaria will stand with it. 2: Aldermark asks for aid and air defense; choose full package, defensive aid only, sanctions only, or decline. 3: Outcome by combined commitment (below). Foreign policy salience x1.3 from G3. |
| Robotics Deal | G2, G6, G10 | 1: A Southstar Valley robotics firm proposes a $2B plant in Autrogan: 3,000 jobs created, 5,000 automated. 2: Workers strike in Haventill. 3: Jobs numbers arrive; the outcome is "retraining boom" or "hollowed out" depending on the player's tech, labor and social answers. Pits Tech and Professionals against Industrial Workers. |
| Redmond Collapse | G4, G7 | 1: A mine collapse traps 14 workers; the response (visit, inquiry, statement) matters. 2: The inquiry finds cost-cutting; choose stricter mine regulation, a voluntary code, or defend the operators. Sets the `mine_reg` flag. |
| Hurricane Marisol | G8 (plus a recovery event in G9) | A storm hits the Lillypearl Archipelago. A crisis response costs 2 AP or $1.0M. Federal power and social program positions decide how an aid package plays. |
| Border Customs Dispute | G5, G10 | 1: Corvania slows cross-border trucks; retaliate, negotiate, or ignore. 2: Settlement or escalation, hitting Farmers and Ranchers, Small Business Owners and Veterans. |

**Aldermark outcome rule.** Each party has a commitment from 0 to 3 (0 = decline, 1 = sanctions only, 2 = defensive aid, 3 = full package; the opposition's is set from its foreign position: +50 or more = 3, +20 to +49 = 2, -19 to +19 = 1, below -19 = 0). Let `S` be their sum. Outcome: **Holds** if `S >= 4`, **Settlement** if `S` is 2 or 3, **Falls** if `S <= 1`.

| Outcome | Commitment 2 or 3 | Commitment 0 or 1 |
| --- | --- | --- |
| Holds | +1.5 momentum; +1.5 support with Veterans, Large Business Owners, Tech and Professionals and Urban Youth | -1.0 momentum; -1.5 support with Industrial Workers, Farmers and Ranchers and Energy and Resource Workers |
| Settlement | +0.5 momentum | +0.5 momentum |
| Falls | -1.5 momentum, -3 credibility | -1.0 momentum; -2 support with Veterans |

**Debates** (two in the general, one in the primary)

A debate is six rounds: an opening, four issue rounds and a closing. Debate 1 (G5) draws its issue rounds from the economy set (trade, taxes, labor, energy, tech); Debate 2 (G9) from the world stage set (foreign, defense, federal, plus the top salience issue). In each round the player picks an approach:

| Approach | Stats used | Notes |
| --- | --- | --- |
| Attack | Charisma, discipline | x1.5 effect if it uses a revealed vulnerability; risk of backlash like attack ads |
| Defend | Discipline, policy knowledge | Safest; halves any negative swing from the round |
| Pivot | Charisma, policy knowledge | Moves the round to your best issue: use that issue's weights instead of the prompted issue's |
| Detail | Policy knowledge | High variance (noise 2.5 instead of 1.5) |

Round score for each side: `0.5 x stat1 + 0.5 x stat2 + issueFit + prep + noise`, where `issueFit` is +2 if the side holds a Plan or Signature card on the issue, +1 for an Outline, and -1 for a soft position; `prep` is +1.5 if the player spent the 2 AP debate prep action (the Debate coach manager adds 2); noise is `Normal(0, 1.5)`. The opposition picks an approach with a weighted random choice. Let `delta = player score - opposition score`. Effects: for each bloc `d`, add `0.35 x delta x (w(d, issue) / 0.111)` support points nationally (`w` is the bloc's weight on the round's issue), and momentum changes by `clamp(0.25 x delta, -1, 1)`. The post-debate snap poll is a one-week bump that fades like any event modifier.

**Content targets**

| Milestone | Questions | Events | Storyline beats | Primary items | Surprise | Debate prompts |
| --- | --- | --- | --- | --- | --- | --- |
| Playable slice (Section 14, step 8) | 16 | 12 | 5 | 8 | 3 | 6 |
| Version 1 | 70 | 60 | 15 | 20 | 10 | 30 |

Version 1 should cover every issue in at least 6 items, every bloc in at least 12, and every region in at least 8.

**Writing guide.** Prompts under 60 words, answers under 25. Keep a serious core and allow dark humor in about 1 item in 6 (for example a campaign bus that breaks down, or a donor who asks for a statue). No hot-button culture topics; use economic, regional and security framings. Every answer needs a cost. The player speaks and acts as a candidate, never as the government (Section 3, "The current government"). Any content written for the game should be treated as a placeholder and documented so the player can fill in real writing later.

## 10. Simulation and polling model

Each bloc in each state gets a support edge for the player's party (A) over the opposition (B), measured in points; a logistic curve turns the edge into a vote split, and turnout turns splits into votes. Everything below is symmetrical, so the same code scores both parties.

**Notation.** `s` is a state, `d` a bloc, `i` an issue. `n(s,d)` is the bloc's share of the state (Section 4), `q(d,i)` its ideal position, `w(d,i)` its issue weight, `p(X,i)` party X's position, `c(X,i)` its clarity, and `t0(d)` and `v(d)` the bloc's base turnout and volatility.

**1. Policy distance.** The perceived position is `p~ = c x p`, and the distance is the weighted average gap, scaled to 0 to 1.

```latex
D_X(d) = \sum_{i} w_{d,i}\,\frac{\lvert \tilde p_{X,i} - q_{d,i} \rvert}{200}
```

**2. Support edge** for the player's party in state `s`, bloc `d`:

```latex
E_{s,d} = K\,[D_B(d)-D_A(d)] + \text{core}_d + \text{cand}_{s,d} + 0.15\,(C_A-C_B) + v_d\,\big[0.5\,(M_A-M_B) + \text{ad}_{s,d} + \text{buzz}_{s,d} + \text{ev}_{s,d}\big] + \text{res}_d + m_s
```

| Term | Meaning | Value |
| --- | --- | --- |
| `K` | Policy weight | 90 |
| `core` | Core Bloc Bonus: +8 if `d` is a key bloc of A, -8 if of B | 8 |
| `cand` | Backstory bonus and liability, running mate appeal, home state (+3 in the home state, +1 elsewhere in its region; running mate +2 in theirs) of A minus the same for B | Section 6 |
| `C`, `M` | Credibility and momentum (Section 8) |  |
| `ad` | Ad pressure effect, below |  |
| `buzz` | Local buzz of A minus B (visits, rallies); decays 35% a week |  |
| `ev` | Event modifiers of A minus B (Section 9); decay 10% a week |  |
| `res` | Card resonance of A minus B for bloc `d` (Section 5), tiers scaled |  |
| `m_s` | State mood from the swing profile | -4 to +4 |

The factor `v(d)` multiplies only the campaign terms (momentum, ads, buzz, events), so volatile blocs react more to what the player does and settled blocs mostly vote on policy and core loyalty.

**3. Ad effect.** Ad pressure `P` for each side decays 30% a week (retention 0.7), and the opposing party's field offices cut it further (8% per level). Attack pressure `Q` follows the same rule. Both pass through a saturating curve.

```latex
g(P) = 1 - e^{-P/6}, \qquad \text{ad}_{s,d} = 12\,[g(P^A_{s,d}) - g(P^B_{s,d})] + 10\,[g(Q^A_{s,d}) - g(Q^B_{s,d})]
```

**4. Vote split among decided voters:**

```latex
x_{s,d} = \frac{1}{1 + e^{-E_{s,d}/22}}
```

So an edge of +22 gives a 73/27 split and +44 gives 88/12.

**5. Undecided and turnout.** Undecided share in week `k` of 12 is `u = 0.02 + 0.10 x (1 - k / 12)` (0.12 at the start). Turnout for supporters of party X in the state and bloc:

```latex
t^X_{s,d} = \operatorname{clamp}\big(t0_d + 0.03\,F_X(s) + 0.002\,\text{enth}_X(d) + 0.02\,[d \in \text{key}_X] + \text{rally}_X(s),\ 0.20,\ 0.95\big)
```

where `F` is the field office level (0 to 3), `enth_X(d) = clamp(100 x (0.5 - D_X(d)), -20, 20)`, and `rally` is the temporary turnout bump from rallies (Section 8).

**6. Votes.** With `N_s = EV x 250,000`:

```latex
V^A_{s,d} = N_s\,n_{s,d}\,(1-u)\,x_{s,d}\,t^A_{s,d}, \qquad V^B_{s,d} = N_s\,n_{s,d}\,(1-u)\,(1-x_{s,d})\,t^B_{s,d}
```

On election day the remaining undecided (`u = 0.03`) vote with turnout `(t^A + t^B) / 2`, splitting `y = clamp(0.5 + 0.004 x E, 0.35, 0.65)` toward A (plus 0.02 if A's key blocs include Retirees, minus 0.02 if B's do).

**7. State result and margin:**

```latex
\text{margin}_s = 100\,\frac{V^A_s - V^B_s}{V^A_s + V^B_s}
```

A positive margin wins the state's electoral votes. The **tipping-point state** is found by ordering the winner's states from widest to narrowest margin and stopping at 74 electoral votes.

**8. Election-day noise.** At the election, before counting, draw one national shift `eta ~ Normal(0, 1.5)` and a state shift `eps_s ~ Normal(0, 1.8)` per state, and add `eta + eps_s` to every `E(s,d)` in that state. These are drawn from the seeded RNG at the end of G12, so the polls never show them.

**9. Polls.** The player sees the pre-noise margin plus sampling error: each state poll adds `Normal(0, 1.8)` to the margin (national poll `Normal(0, 0.9)`), scaled by 0.7 with the Data guru. Bloc crosstabs show the support split with `Normal(0, 3.5)` error and a +/- range. The Data guru's internal poll has error `Normal(0, 0.5)`.

**10. Momentum, credibility, bandwagon.**

```latex
M_{t+1} = \operatorname{clamp}\big(0.8\,M_t + \text{events}_t + 0.15\,(\text{natMargin}_t - \text{natMargin}_{t-1}),\ -10,\ 10\big)
```

Credibility changes only through card changes, gaffes, backlash and event answers, and is clamped to 0 to 100.

**11. Weekly resolve order** (`sim/resolve.ts`)

1. Apply queued player actions: update funds, AP, ad pressure, local buzz, field office progress, research queues.
2. Resolve completed research and open the draft screen if needed (Section 5).
3. Apply event effects from the week's answers.
4. Run the opposition AI's actions with the same functions.
5. Apply decays (ad pressure, buzz, events, momentum).
6. Recompute `D`, `E`, `x`, `u`, turnout and votes for every state and bloc.
7. Generate polls with sampling error; update momentum from the bandwagon term; append to `polls.history`.
8. Advance the week.

**12. Primary scoring.** For candidate `c`, bloc `d` and state `s`, `score = -K x D_c(d) + faction_c(d) + cand + v_d x (0.5 M + ad + buzz + ev) + home`, where `faction_c(d)` is +10 for a rival's key bloc. A candidate's share is `exp(score / 12) / sum over candidates of exp(score / 12)`, weighted by the primary electorate `n(s,d) x affinity(d)` (Section 7). Delegates follow from the shares.

**Worked example (for unit tests).** Industrial Workers have ideals `q = (trade -70, taxes 20, labor 70, energy -20, tech -60, defense 20, social 40, federal 10, foreign -20)` and weights `0.28, 0.20, 0.14` on trade, labor, tech and `0.0633` elsewhere. Party A has positions `(-60, 20, 60, -10, -50, 20, 40, 10, -20)` at clarity 1.0, giving `D_A = 0.034`. Party B has `(50, -30, -40, -60, 40, 40, -20, -20, 50)`, giving `D_B = 0.434`. The policy term is `90 x (0.434 - 0.034) = 36.0`, so with no other terms `x = 1 / (1 + e^(-36/22)) = 0.84`: 84% of decided Industrial Workers back A.

**Starting parameter values** (all in `data/params.json`)

| Parameter | Value | Parameter | Value |
| --- | --- | --- | --- |
| Policy weight K | 90 | Logistic scale | 22 |
| Core Bloc Bonus | 8 | Credibility coefficient | 0.15 |
| Momentum coefficient | 0.5 | Momentum decay | 0.8 |
| Bandwagon coefficient | 0.15 | Ad amplitude, scale | 12, 6 |
| Attack amplitude | 10 | Ad retention | 0.7 |
| Buzz retention | 0.65 | Event decay | 0.90 |
| Field office turnout per level | 0.03 | Field office ad reduction per level | 0.08 |
| Election national noise | 1.5 | Election state noise | 1.8 |
| State poll error | 1.8 | National poll error | 0.9 |

**Tests the sim must pass** (`test/sim.test.ts`)

- The same seed and action log produce byte-identical results.
- Swapping the roles of A and B swaps the results exactly (before noise).
- Raising ad pressure for a party never lowers its support, with diminishing gains.
- Shares in every state sum to 1, votes are non-negative, and electoral votes total 147.
- The worked example above reproduces within 0.01.

## 11. Election night, results, difficulty and endings

After week G12 the game resolves the election in one deterministic step, then plays it back as a staged election night, then opens a post-game breakdown and an epilogue chosen from the run's flags.

**Election night playback**

1. The map starts uncolored with the 74-vote line shown on a running tally bar (player versus opposition, with popular vote below).
2. States call in five waves, one region group at a time: New Amland and Lillypearl Archipelago; Southstar Valley and Factory Row; Copper Lane and Whitegrain Plains; Corvana Corridor; Dunn Mountains.
3. Within a wave, states are called from the widest margin to the narrowest at about 1.2-second steps. A state with a margin under 1 point shows "too close to call" until the end of its wave, then resolves.
4. A commentary ticker draws from `data/commentary.json` (about 40 lines keyed to conditions, such as first state called, an upset against a poll lead, the tipping-point state, or a state flipping from the neutral baseline).
5. Players can fast-forward. The final screen is a victory or concession message, then the breakdown.

**Post-game breakdown** (tabs)

| Tab | Content |
| --- | --- |
| Result | Winner, electoral votes, popular vote and margin, tipping-point state, the five closest states |
| Map | Final map beside the start-of-general map; states that changed hands are outlined |
| Blocs | For each bloc, support and turnout against the start-of-general baseline; a decisive-bloc ranking: for each bloc, recompute the result with its support set back to the baseline, and report the change in electoral votes |
| Timeline | Line chart of the national margin by week with markers for debates, storyline beats and gaffes |
| Money | Spend by category (ads, field, visits, research, fundraising) and states won per $M, for both parties |
| Opposition | Where the opposition spent, its key blocs and platform, and its biggest moves |
| Platform | Every card with its final tier and clarity, flip-flops, and the credibility trace |
| Share | A copyable text summary with the seed, party name and score |

**Scoring** (rounded; the same formula feeds the leaderboard)

```latex
\text{score} = \operatorname{round}\Big(\text{mult}\times\big[6\,\text{EV} + 15\,\max(0,\text{popMargin}) + 600\,[\text{win}] + 200\,\text{delegateShare} + 20\,\min(5,\text{unspent}) + 40\,\text{flipped}\big]\Big)
```

`EV` is the player's electoral votes, `popMargin` the national popular vote margin in points, `delegateShare` the player's share of primary delegates (0 to 1), `unspent` the funds left in $M, and `flipped` the number of states the player won that the opposition led at the start of the general. A primary elimination scores `100 x delegateShare x mult`. A plausible maximum is about 2,970 on Hard; the leaderboard rejects anything above 3,500.

**Difficulty**

| Setting | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Opposition target (popular margin, EV, Section 6) | +2.0, 82 | 0.0, 73.5 | -2.0, 65 |
| Opposition AI | Reactive; 50% of buys suboptimal; no counter-programming | Greedy by state value | Greedy plus counter-programming and smarter research |
| Opposition attack chance when behind | 20% | 50% | 80% |
| Opposition income multiplier | 0.9 | 1.0 | 1.1 |
| Player funds multiplier | 1.2 | 1.0 | 0.9 |
| Base gaffe chance | 8% | 12% | 15% |
| Negative event effects | x0.85 | x1.0 | x1.15 |
| Election noise (national, state) | 1.0, 1.4 | 1.5, 1.8 | 2.0, 2.2 |
| State poll error | 1.4 | 1.8 | 2.2 |
| Primary field | 2 rivals, each -5 candidate quality | 2 rivals | 3 rivals, including the outsider |
| Score multiplier | 0.8 | 1.0 | 1.3 |

**Endings.** Each run ends in exactly one of nine endings.

| Ending id | Condition (player EV out of 147) |
| --- | --- |
| `landslide_win` | Wins with 110 or more |
| `clear_win` | Wins with 90 to 109 |
| `narrow_win` | Wins with 74 to 89 |
| `split_win` | Wins the electoral vote but loses the popular vote |
| `split_loss` | Loses the electoral vote but wins the popular vote |
| `narrow_loss` | Loses with 58 to 73 |
| `clear_loss` | Loses with 40 to 57 |
| `landslide_loss` | Loses with under 40 |
| `primary_defeat` | Eliminated in the primary |

**Epilogue assembly** (`data/epilogues.json`). An epilogue is up to eight short paragraphs picked by priority from tagged lines:

| Slot | Chosen from | Condition keys |
| --- | --- | --- |
| 1 The night | Ending text | Ending id, tipping-point state region |
| 2 The platform | Two lines from the player's strongest cards (Signature first, then Plan) | Card `legacy.win` or `legacy.loss`; add a `legacy` field with both strings to each card in Section 5 |
| 3 The coalition | One line per key bloc | The bloc's final support above or below 55% |
| 4 The world | Aldermark outcome and the player's commitment | `ald_outcome`, `ald_commit` |
| 5 Industry | Robotics Deal outcome | `robotics_outcome` flag |
| 6 The mines | Redmond outcome | `mine_reg` flag |
| 7 The islands | Hurricane response | `hurricane_response` flag |
| 8 The border | Border dispute outcome | `border_outcome` flag |

For each slot, take the first line (by `priority`) whose conditions match, and skip the slot if none match. The primary defeat ending uses slots 1 and 3 only.

**After the game.** Offer "Replay this seed with the same party" (same world, same opposition), "New seed, same party", and "New party". Every finished run writes a run summary for the leaderboard and anonymous stats (Section 12).

## 12. Cloudflare data model and screens

Cloudflare D1 (SQLite) holds only player-owned data (saves), public data (the leaderboard) and write-only anonymous run stats, and a small Worker API in front of it validates every write; all game content stays in the shipped JSON files, so rule changes never need a database migration.

**Why an API.** The browser cannot talk to D1 directly, so every read and write goes through `/api/*` routes in the same Worker that serves the game. That is an advantage here: the validation code can import the same `src/game` modules the browser uses.

**Sessions.** On first load the client calls `POST /api/session` with a Turnstile token. The Worker creates a `users` row and sets an HttpOnly, Secure, SameSite=Lax cookie holding a signed token (HMAC-SHA256 using the `SESSION_SECRET` secret, through Web Crypto) with the user id and a 180-day expiry, renewed on use. Every write route also requires a custom `X-Amcaria` header, which blocks simple cross-site form posts. Optional account link: `GET /api/auth/google/start` and `/callback` run a standard OAuth code flow in the Worker and attach the Google subject to the current user in `identities`. If that Google account is already linked to another user, sign in as that user and offer to copy over any saves that exist only locally. A hosted sign-in service is an alternative if you would rather not maintain the OAuth code.

**Tables** (migration `migrations/0001_init.sql`)

```sql
CREATE TABLE users (
  id             TEXT PRIMARY KEY,           -- random UUID
  display_name   TEXT,                       -- 1 to 20 characters, optional
  created_at     INTEGER NOT NULL,           -- unix seconds
  last_seen      INTEGER NOT NULL,
  share_stats    INTEGER NOT NULL DEFAULT 1,
  theme          TEXT NOT NULL DEFAULT 'system',
  reduced_motion INTEGER NOT NULL DEFAULT 0,
  runs           INTEGER NOT NULL DEFAULT 0,
  wins           INTEGER NOT NULL DEFAULT 0,
  best_score     INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE identities (
  provider TEXT NOT NULL,                    -- 'google'
  subject  TEXT NOT NULL,
  user_id  TEXT NOT NULL REFERENCES users(id),
  PRIMARY KEY (provider, subject)
);

CREATE TABLE saves (
  user_id        TEXT NOT NULL REFERENCES users(id),
  slot           INTEGER NOT NULL CHECK (slot BETWEEN 1 AND 3),
  schema_version INTEGER NOT NULL,
  updated_at     INTEGER NOT NULL,
  stage          TEXT NOT NULL,
  week           INTEGER NOT NULL,
  seed           TEXT NOT NULL,
  difficulty     TEXT NOT NULL,
  party_name     TEXT NOT NULL,
  state_json     TEXT NOT NULL,              -- full GameState, under 150,000 characters
  PRIMARY KEY (user_id, slot)
);

CREATE TABLE leaderboard (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id),
  display_name  TEXT NOT NULL,
  score         INTEGER NOT NULL,
  difficulty    TEXT NOT NULL,
  ending        TEXT NOT NULL,
  ev            INTEGER NOT NULL,
  pop_margin    REAL NOT NULL,
  party_name    TEXT NOT NULL,
  key_bloc_1    TEXT NOT NULL,
  key_bloc_2    TEXT NOT NULL,
  seed          TEXT NOT NULL,
  game_version  TEXT NOT NULL,
  created_at    INTEGER NOT NULL
);
CREATE INDEX idx_lb_score  ON leaderboard (difficulty, score DESC);
CREATE INDEX idx_lb_recent ON leaderboard (difficulty, created_at DESC);

CREATE TABLE run_stats (                     -- no user id: anonymous
  id             TEXT PRIMARY KEY,
  created_at     INTEGER NOT NULL,
  game_version   TEXT NOT NULL,
  difficulty     TEXT NOT NULL,
  key_bloc_1     TEXT, key_bloc_2 TEXT,
  backstory      TEXT, manager TEXT,
  ending         TEXT, ev INTEGER, pop_margin REAL, delegate_share REAL,
  opp_key_bloc_1 TEXT, opp_key_bloc_2 TEXT,
  data_json      TEXT                        -- final cards and spend by category
);
```

Saves keep the whole `GameState` in one `state_json` text column, so the schema never has to follow the shape of the state.

**API routes** (all JSON; "session" means a valid session cookie)

| Route | Who | Purpose |
| --- | --- | --- |
| `POST /api/session` | Anyone with a Turnstile token | Create an anonymous user and set the cookie |
| `GET /api/me`, `PATCH /api/me` | Session | Read or change display name and settings |
| `DELETE /api/me` | Session | Delete the user, saves and leaderboard rows (the "delete my data" button) |
| `GET /api/saves` | Session | List the three slots (metadata only) |
| `GET /api/saves/:slot`, `PUT /api/saves/:slot`, `DELETE /api/saves/:slot` | Session | Load, write or delete one save |
| `GET /api/leaderboard?difficulty=&limit=` | Anyone | Top scores for a difficulty; cached at the edge for 60 seconds |
| `POST /api/leaderboard` | Session plus Turnstile | Submit a finished run |
| `POST /api/stats` | Session | Write one anonymous run summary, only if the user's `share_stats` is on; no read route exists |
| `GET /api/auth/google/start`, `GET /api/auth/google/callback` | Anyone | Optional account link |

**Validation rules** (`worker/validate.ts`; unknown fields are rejected)

| Route | Rules |
| --- | --- |
| Save | Slot 1 to 3; `state_json` a string under 150,000 characters that parses as JSON with a known `schemaVersion` and stage |
| Leaderboard | `score` integer 0 to 3,500; `difficulty` one of easy, normal, hard; `ev` integer 0 to 147; `ending` one of the nine ids; display name 1 to 20 characters after filtering; two valid key bloc ids; party name up to 30 characters; at most 20 submissions per user per day; `created_at` set by the server |
| Stats | Only known keys; under 4 KB; skipped if `share_stats` is off |

**Local save first.** The game autosaves to `localStorage` at the end of every phase and syncs to the API at the end of each week and on leaving the page. If both copies changed since the last sync, the newest `updated_at` wins and the player is shown a one-line notice.

**Abuse protection.** Turnstile guards session creation and score submission. Add a Cloudflare rate-limiting rule (or the Workers rate-limiting binding) on write routes, for example 10 requests a minute per IP. In v1 the leaderboard is honor-system within the validated ranges. A later hardening step stores the seed plus the compressed action log and re-simulates it in the Worker to confirm the score; this works because the sim is deterministic and shared. A full re-simulation needs more CPU time than the free Workers plan allows, so plan on the Workers Paid plan (about $5 a month) if you turn it on.

**Limits that matter** ([D1 limits](https://developers.cloudflare.com/d1/platform/limits/)). A row can hold 2 MB, so a 150 KB save is fine. Free-plan databases hold up to 500 MB, and a Worker can run 50 queries per request on the free plan (1,000 on paid), so keep every route to a handful of queries and use `db.batch()`, which counts as one.

**Local development and deploy.** `npm run dev` runs the app and the Worker together with a local D1 database. `wrangler d1 migrations apply` applies schema changes. Connect the GitHub repository to Cloudflare's Git-connected builds to deploy on every push.

**Privacy.** Anonymous run stats are on by default, with a plain-language line in Settings ("Share anonymous results to help balance the game") and a toggle. Stats contain no user id and no free-text fields. Display names are free text, so filter them in the Worker and keep a manual way to delete rows with wrangler d1 execute.

**Screens** (desktop-first, minimum width 1024 px; phone layout is a stretch goal)

| # | Screen | Purpose and key parts |
| --- | --- | --- |
| 1 | Title | New game, Continue, Leaderboard, How to play, Settings |
| 2 | Setup: identity | Name, color, slogan, symbol, live preview |
| 3 | Setup: key blocs | 12 bloc cards; pick 2; strength heat strips, perk, locked planks, conflict warning |
| 4 | Setup: ideology | Locked planks, sliders for the rest, bloc approval hints |
| 5 | Setup: candidate | Stats point-buy, backstory, campaign manager |
| 6 | Setup: review | Summary, coalition math, seed field, difficulty |
| 7 | Primary hub | Delegate tracker, calendar, rival cards, unity meter |
| 8 | Dashboard | Tile map, national poll, resource bar, week timeline, alerts |
| 9 | State panel (drawer) | Margin and trend, bloc breakdown, field level, ads, local events |
| 10 | Bloc panel (drawer) | Where the bloc lives, issue positions, support and turnout |
| 11 | Action planner | Queue of actions, projected effects with ranges, undo |
| 12 | Platform board | 9 issue lanes, card tier, clarity, research queue |
| 13 | Draft | Pick one of three policy cards |
| 14 | Question and event card | Prompt, speaker, 2 to 4 answers, effect hints after answering |
| 15 | Debate | Six rounds, approach picker, score bar |
| 16 | Convention | Platform review, running mate, opposition reveal, bounce |
| 17 | Election night | Map, tally bar, ticker, fast-forward |
| 18 | Post-game | The eight tabs in Section 11 |
| 19 | Epilogue | Assembled paragraphs and final score |
| 20 | Leaderboard | Tabs by difficulty, your best, copy share text |
| 21 | Saves | Three slots, load, delete |
| 22 | Settings | Theme, reduced motion, anonymous stats, account link, delete my data |
| 23 | Help | Glossary of terms and a tutorial overlay for the first run |

**Map shading.** Each state tile uses the winning party's color on a four-step lightness ramp (margin under 2 "toss-up" in a neutral hatch, 2 to 5 lean, 5 to 10 likely, over 10 safe), and always prints its margin number and EV so color is never the only signal. The Dashboard has toggles for a region overlay, a bloc overlay (shows a chosen bloc's share), and a field office overlay.

**Accessibility and polish.** Full keyboard support; focus outlines; a colorblind-safe default pair for parties plus pattern fills; the reduced-motion setting disables map and election-night animation; text scales with the browser setting.

## 13. Balancing, testing and open questions

Balance is checked by a headless harness that plays thousands of seeded games with simple bots, so tuning is driven by numbers rather than feel, and every parameter lives in `data/params.json` so it can change without code edits.

**Balance harness** (`tools/balance.ts`, run in Node with `tsx`, using `sim` and `ai` only)

| Bot | Behavior |
| --- | --- |
| `noop` | Answers events at random, never spends or researches |
| `random` | Spends AP at random on legal actions |
| `greedy` | Each week buys ads and offices in the highest `EV x closeness` states, visits swing states, researches the issue with the largest gap to a large swing bloc |
| `expert` | Greedy, plus saves funds for G9 to G12, times offices by week 4, answers events by expected support gain |

A standard run is 66 key-bloc pairs x 30 seeds x one bot x one difficulty (1,980 games, a few seconds each).

**Targets**

| Metric | Target |
| --- | --- |
| Normal, `noop` bot win rate | 15% to 30% |
| Normal, `greedy` bot win rate | 45% to 60% |
| Normal, `expert` bot win rate | 60% to 75% |
| Easy, `greedy` bot win rate | 65% to 80% |
| Hard, `expert` bot win rate | 40% to 55% |
| Win rate of each key-bloc pair (Normal, `greedy`) | 35% to 65%; flag pairs outside this |
| States within 4 points at the start of the general | 6 to 9 in 100% of runs |
| Close races (Normal, `expert`, player EV from 55 to 92) | At least 70% of runs |
| Median tipping-point margin | Under 3 points |
| Runs that run out of funds before G10 (`greedy`) | Under 30% |
| Share of the `greedy` bot's budget on any one action type | Between 15% and 55%, which shows no action dominates |
| Primary: player wins nomination outright (`greedy`, Normal) | 60% to 80%; brokered 10% to 25%; elimination under 15% |

**Tuning order** when targets are missed: Policy weight `K`, ad amplitude and scale, field office turnout effect, Core Bloc Bonus, event magnitudes, then noise levels. Change one at a time and re-run.

**Other tests**

- Unit and property tests for sim invariants (Section 10), run with Vitest in its Node environment.
- Type check: `tsc --noEmit` (part of `npm run build`) passes with `strict` on and no `any`.
- Seeded snapshot tests: three fixed seeds produce stored result files; a change that moves them must be reviewed.
- Content validation (`tools/validate.ts`): ids unique, every referenced id exists, tag values are legal, effect magnitudes in range, each answer has at least one cost, every storyline beat reachable.
- Save tests: load every old `schemaVersion` fixture and migrate it.
- Worker and D1 tests (validation, sessions, size limits, rate limits) with Vitest and `@cloudflare/vitest-pool-workers` (Section 12).
- Manual playtests in three rounds: the builder, then 5 to 10 friends, then a public beta using anonymous stats.

**Risks and mitigations**

| Risk | Mitigation |
| --- | --- |
| A dominant strategy (for example, ads in the biggest states every week) | Diminishing returns, media cost index, finite AP, an opposition that counters, bot budget targets |
| The opposition feels unfair or random | The reveal and post-game show its key blocs and why; generation is deterministic from the seed |
| A key-bloc pair is clearly weak | Per-pair win-rate target; tune perks for the pair, not the whole system |
| Content workload (about 200 authored items) | Strict schema, validator, slice first (Section 14), batch writing sessions by region and issue |
| Foreign policy feels politically loaded | Fictional countries, balanced framing in both the engaged and isolated answers, each answer has real costs |
| Leaderboard cheating | Worker validation limits, Turnstile, rate limiting, later server-side re-simulation |
| Save breakage between versions | `schemaVersion`, migrations, fixtures |
| Performance | The sim is about 216 bloc-state cells per recalculation, so even the 300-iteration opposition solver should finish in well under 100 ms |

**Open questions** (each has a default, so the build can proceed; tell me which to change)

| Question | Default if you do not say otherwise |
| --- | --- |
| Working title of the game | "Amcaria: The Campaign" |
| Should any states split their electoral votes (Isaac's Isles and Cullen Cove are the natural candidates)? | No, all winner-take-all in v1 |
| Running mate chosen at the convention (my plan) or in the party creator? | At the convention, because it depends on the primary result |
| Leaderboard names | Optional display name; otherwise "Anonymous Candidate" plus 4 digits |
| Visual style | Editorial, flat UI with a newspaper-style serif for headings, a muted palette, no illustrations |
| Who writes the first content slice (about 40 items)? | I draft all items and cards for your review |
| Opposition party naming tone | Neutral invented names (for example "Heritage Union", "Forward League") |
| Phone support | Stretch goal after v1 |
| Anonymous stats on by default | On, with a clear toggle in Settings |

## 14. Step-by-step build plan

The build is 16 steps (0 to 15), each one small enough to finish, test and review before starting the next; you will have a bare but playable general election after Step 6, a content-rich playable slice after Step 8, and a complete offline game after Step 12.

**How we work through it.** Say "start step N". For each step I will (1) restate its scope and ask only the questions that block it, (2) write the code, data and tests, (3) tell you exactly how to run and check it, and (4) wait for your feedback before moving on. Sizes are relative effort: S small, M medium, L large.

| Step | What we build | Depends on | Size | Done when |
| --- | --- | --- | --- | --- |
| 0 | **Scaffold.** Repository and folders (Section 2), Cloudflare account, one Worker project with static assets, a D1 database, a React and Vite app wired to the Cloudflare Vite plugin, local dev with a local D1, TypeScript in `strict` mode with `wrangler types` generating the Worker bindings, Vitest wired up | None | S | `npm run build` type-checks cleanly, a blank page deploys to a Cloudflare preview deployment and one placeholder test passes |
| 1 | **Data foundation.** `params`, `regions`, `states`, `demographics`, `issues` JSON from Sections 3 to 5 and 10, their TypeScript types, plus `tools/validate.ts` | 0 | M | Validator passes: shares sum to 100 per state, electoral votes total 147, every id resolves |
| 2 | **Simulation core.** Seeded RNG, distance, support edge, turnout, votes, margins, electoral tally (Section 10), with a command-line runner | 1 | M | All tests in Section 10 pass, including the worked example; the CLI prints a result for two sample parties |
| 3 | **Party creator.** Screens 2 to 6: identity, key blocs, locked planks and conflict rule, sliders, candidate stats, backstory, manager | 1, 2 | M | A valid party can be created and serialized to `GameState`; contested planks and perks apply correctly |
| 4 | **World and opposition generation.** Swing profile, contested value, solver, distinctness and swing guarantee, difficulty targets, opposition identity | 2, 3 | L | Over 200 seeds the swing guarantee holds in 100%, and the neutral margin lands within 1.5 points of the difficulty target in at least 90% |
| 5 | **Dashboard and map.** Tile map, shading, state and bloc drawers, national poll panel, resource bar, driven by sim output | 2, 4 | M | The map renders from a generated world and drawers show per-bloc numbers that match the CLI output |
| 6 | **General-election loop.** Weekly resolve order, resources, action planner (ads, field offices, visits, rallies, fundraising), polls with noise, opposition AI behaviors, localStorage autosave, basic results screen, events stubbed | 4, 5 | L | A 12-week game can be played to a result; a recorded action log replays to identical results |
| 7 | **Policy cards and research.** Platform board, research ladder, drafts, riders, flip-flop and conflict rules, resonance; first 20 cards | 6 | L | Researching a card changes clarity and position, the map responds, and the state drawer shows why |
| 8 | **Question and event engine.** Item schema, selection algorithm, effects, flags, follow-ups, coverage quotas, validator extension, content slice (16 questions, 12 events, 5 storyline beats, 3 surprises) | 6, 7 | L | A full run draws varied items with no repeats, quotas are met in tests, and every effect type works |
| 9 | **Primary and convention.** Rivals, factional primary, delegates, unity, dropouts and endorsements, brokered and elimination outcomes, running mate, convention sequence, opposition reveal | 4, 6, 8 | L | A run flows from party creator through all five contests and the convention into G1 |
| 10 | **Debates.** Debate screen, approaches, scoring, prep action, effects on support and momentum | 8, 9 | M | The primary debate and both general debates are playable and visibly move the polls |
| 11 | **Storylines, opposition research and attacks.** Five storylines with flags, vulnerabilities, attack ads and backlash, rapid response, Aldermark outcome rule | 8, 10 | L | All five storylines fire on schedule with correct branching; attack and backlash behavior is covered by tests |
| 12 | **Election night, results and endings.** Playback, commentary, the eight breakdown tabs, scoring, nine endings, epilogue assembly with placeholder text | 6, 11 | M | A finished run plays election night and a full breakdown; tests reach all nine endings |
| 13 | **Cloudflare backend.** Session cookies, optional Google sign-in, D1 migrations, Worker API with validation, cloud saves, leaderboard, anonymous run stats, Turnstile and rate limits | 12 | M | Saves round-trip across two browsers; API tests pass locally and on a preview deploy; leaderboard shows a submitted run |
| 14 | **Content expansion and balance.** Grow to version 1 content (70 questions, 60 events, 15 beats, 54+12 cards, epilogues), run the harness, tune until the Section 13 targets are met | 12, 13 | L | Content validator clean; every target in Section 13 met on Normal, with Easy and Hard in range |
| 15 | **Polish and launch.** Tutorial overlay and help, accessibility pass, settings, error handling, performance check, production deploy, launch checklist | 14 | M | Launch checklist complete and the site is live |

**Progress tracker** (tick a step when you have reviewed and accepted it) (Xs are ticks)

- [X] Step 0: Scaffold
- [PARLY] Step 1: Data foundation
- [ ] Step 2: Simulation core
- [ ] Step 3: Party creator
- [ ] Step 4: World and opposition generation
- [ ] Step 5: Dashboard and map
- [ ] Step 6: General-election loop (first playable)
- [ ] Step 7: Policy cards and research
- [ ] Step 8: Question and event engine (playable slice)
- [ ] Step 9: Primary and convention
- [ ] Step 10: Debates
- [ ] Step 11: Storylines, opposition research and attacks
- [ ] Step 12: Election night, results and endings (offline-complete)
- [ ] Step 13: Cloudflare backend
- [ ] Step 14: Content expansion and balance
- [ ] Step 15: Polish and launch
