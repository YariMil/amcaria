This project is for Amcaria: The Political Campaign, a New Campaign Trail style webpage where you manage a political game in the fictional country of Amcaria while answering questions, fielding campaign operatives, buying ads, and other campaign actions. This is the spirit of the project and everything should be made in service of this goal.

Refer to the AmcariaPlan.md document when making decisions about how to code certain game components.

- **Frontend:** React 19 + TypeScript + Vite, React Router, plain CSS (no Tailwind).
  Source lives in `src/`
- **Backend:** a Cloudflare Worker in `worker/index.ts`, configured by `wrangler.jsonc`.
- **Database:** Cloudflare D1, with SQL migrations in `migrations/`. Add new
  migrations as new numbered files (`00NN_description.sql`); never edit one that
  has already been applied.
- **Commands:** `npm run dev` (dev server), `npm run build` (type-check + build).
  Run `npm run build` before calling a code change done, and say so if it fails.
