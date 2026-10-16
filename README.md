# يُسر — Yusr

**Live site: https://yusr-sa.vercel.app**

Describe a business in everyday Arabic → the AI (DeepSeek) asks up to 4 questions → picks the primary and additional
activities from Balady's official catalog (2,760 activities). Codes that are not in the catalog are rejected on the server.

What a user can get back:

- **Matched activities**: official names and codes, why each fits, how many real licences use it, a "نشاط صحي" badge where
  licences classify it that way, related permits, and a documented licensing path for known cases.
- **A choice** when they answer "غير متأكد" and the answer changes the code (e.g. men/women/children salon) — the site
  never guesses; the user picks one or more.
- **The Productive Families route** (Social Development Bank) for production inside the home, instead of a factory code.
- **A correction loop**: "لا، أعد التحليل" asks what is wrong and re-analyses with that note.
- **خطة الترخيص (licensing plan)**: ordered steps with links to the official services, a document checklist per step, and
  progress saved on the device (the last result is restored when the user comes back). Copy or print/PDF.
- **A municipal fee ESTIMATE** inside the plan: city + shop area (+ workers for health activities) → licence fee, waste
  collection, inspection and health certificates, computed from the Municipal Services Fees Regulation (decision 23542 and
  its amendments). Always labelled "تقدير فقط"; Balady's platform computes the final amount. Premises over 5,000 m², hotels
  and ATMs are referred to Balady's official fee calculator. Fees of other agencies (commercial registration, chamber,
  SFDA…) are not estimated.
- **نبض السوق (market pulse)** inside the plan: for the chosen city's municipality, how many licences Balady issued for each
  activity (Q2 and Q4 2025), its rank among all activities, its growth compared with the whole market, its share compared
  with the national rate, and a monthly chart. Cities without separate data fall back to national figures. These are issued
  licences (may include renewals) — an indicator, not a feasibility study.

## Run locally

Needs [Node.js](https://nodejs.org) (LTS) and [Git](https://git-scm.com).

```bash
git clone https://github.com/Anas-Aboud/Yusr.git
cd Yusr
npm install
npm run dev
```

Open http://localhost:3000. To use the AI locally, create a file named `.env.local` in the project folder (copy
`.env.example`) and add the team's DeepSeek key — ask Anas for it privately:

```
DEEPSEEK_API_KEY=sk-...
DEEPSEEK_MODEL=deepseek-flash      # optional — or deepseek-v4-pro
DEEPSEEK_REASONING=low             # optional — low (default) | none (faster, less careful) | high
```

`.env.local` is git-ignored, so the key is never uploaded. **Never paste the key into any other file, a commit, or the
group chat.** Without a key the site still runs, but it shows catalog search results "for guidance only" instead of
selecting activities — fine for design and text changes.

## Working as a team

1. **Before you start:** `git pull` to get everyone's latest changes.
2. Make your change and check it at http://localhost:3000.
3. **When you're done:**
   ```bash
   git add -A
   git commit -m "short description of what you changed"
   git push
   ```
4. If `git push` is rejected because someone pushed first, run `git pull`, then `git push` again.

Small text or data edits (for example a verified record in `lib/data/cases.ts`) can also be made directly on GitHub:
open the file → pencil icon → **Commit changes**.

## Live site & deployment

The site is hosted on Vercel and deploys **automatically**: every push to `main` updates
https://yusr-sa.vercel.app within about a minute. Nobody needs to deploy manually.

- The DeepSeek key is stored in Vercel's project settings (Environment Variables, marked sensitive). Only the project
  owner (Anas) can change it.
- On Vercel, analysis and feedback logs go to the function logs (Vercel's disk is read-only).
- On the free plan, Vercel may not build preview links for pushes made by teammates. If that happens, open a pull
  request on GitHub and Anas merges it — the live site then updates as usual.

## How it works

| Part | File |
| --- | --- |
| Page UI | `components/Yusr.tsx`, `app/globals.css` |
| Analysis (prompt, validation, fallback) | `lib/analyze.ts` |
| DeepSeek client (server only) | `lib/deepseek.ts` |
| Official catalog | `lib/data/catalog.json` — refresh with `npm run update-catalog` |
| Real-world licence usage | `lib/data/license-usage.json` — counts and detailed names from 110,325 licences Balady issued (2025–2026 open data) |
| Verified records (35) + documented paths | `lib/data/cases.ts` |
| Licensing plan steps | `lib/plan.ts`, `components/PlanZone.tsx` |
| Fee estimate (regulation rates, city classes) | `lib/fees.ts` |
| Activity → fee category (from issued licences, 505 activities) | `lib/data/fee-categories.json` |
| Market pulse (server) + API | `lib/market.ts`, `app/api/market/route.ts`, `components/MarketPulse.tsx` |
| Licences per activity × region × month (103,863 licences, Q2+Q4 2025) | `lib/data/market.json` — rebuild with `npm run build-market -- "folder"` |
| Personal-data scrubbing, logging, rate limit | `lib/server-utils.ts` |

Where the verified records come from:

- **Cases 1–10** (26 records): the original team's research, verified 2026-09-15.
- **Case 11**: the Productive Families Regulation (Council of Ministers decision 92) — home-based production.
- **Cases 12–16**: settled from the detailed names on issued licences (cloud kitchens, bakeries, dates shops, wedding halls, furnished apartments).
- **Case 17**: owner decision for delivery companies (532011 by default, 532013 when orders come through an app) — not a Balady ruling; the result always asks the user to confirm with Balady.

To add a verified case: add a record group to `CASES` in `lib/data/cases.ts` (and optionally a path in `CASE_PATHS`).
The AI receives these cases as reference rules on every request.

To refresh the licence usage with new open-data files from Balady (CSV or XLSX), put them in one folder and run:

```bash
npm run build-license-usage -- "C:/path/to/folder"
```

Note this replaces the current index with what is in that folder, so include all files you want counted.

Locally, interactions and feedback are appended to `.data/*.jsonl` for later review.
