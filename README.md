# يُسر · Yusr

[Open the Arabic demo](https://yusr-sa.vercel.app/) · [Browse the matching logic](lib/analyze.ts) · [Run the offline tests](tests/yusr.test.mjs)

A Saudi business owner may know exactly what they sell without knowing the wording Balady uses for the activity. A café selling ready-packed beans, for example, may need a different set of activities from a café roasting beans on site.

Yusr is an Arabic-language prototype that helps owners look up relevant activity codes, prepare a licensing checklist and explore municipal costs and licence statistics.

I participated in the **Tanmiyah Thon** hackathon with Yusr. I used AI tools during development. The app also uses DeepSeek at runtime when configured.

## Try a business description

> أبغى أفتح مقهى في جدة وأبيع أكياس بن جاهزة من مورد محلي.

This describes a café in Jeddah that resells packaged coffee from a local supplier. Use fictional examples and leave out personal or confidential information.

![Yusr’s Arabic interface with the café example ready for analysis](docs/arabic-demo.png)

1. **Clarify the activity.** The model can ask up to four questions, one at a time. If the answer is uncertain, the app can offer alternatives for the user to confirm.
2. **Check the suggestions.** The server checks proposed codes against a saved Balady catalog, removes duplicates and supplies names from the catalog. A valid code can still be the wrong match. Users can flag a result and explain what needs correcting.
3. **Prepare a plan.** Review steps, documents and service links. Selected cases have specific paths, including a Productive Families route for home production. Other plans use general rules. Check off steps, copy the plan or print it to PDF.
4. **Explore costs and local activity.** Select a city and enter the premises area and, where applicable, worker count. Compare licence issuance across two quarters by municipality or nationally.

## How it works

The app uses Next.js App Router, React, TypeScript and CSS. It reads bundled data snapshots. An optional Redis connection shares usage counters and AI quotas across servers.

| Component | Responsibility |
| --- | --- |
| [Arabic interface](components/Yusr.tsx) | Collects descriptions, answers, corrections and choices. Saves a completed plan in browser storage only on request. |
| [Analysis API](app/api/analyze/route.ts) → [analysis](lib/analyze.ts) | Validates descriptions, prepares the catalog and reference cases for [DeepSeek](lib/deepseek.ts), then checks returned codes. Without a key or on provider failure, [local search](lib/catalog.ts) offers candidates for manual review. |
| [Licensing plan](lib/plan.ts) and [fee rules](lib/fees.ts) | Build checklists and calculate estimates in TypeScript. The language model does not calculate fees. |
| [Market API](app/api/market/route.ts) and [market calculations](lib/market.ts) | Aggregate monthly counts into totals, rank, share and growth. Unknown regions fall back to national data. |
| [Feedback API](app/api/feedback/route.ts) | Counts positive and negative verdicts. |

## Data and limits

- **Activities.** The [Balady activity search](https://apps.balady.gov.sa/LicenseStandard/) snapshot contains 2,760 distinct codes, fetched 24 September 2026. The [17 reference cases](lib/data/cases.ts) contain 35 records. They are project guidance. Some include judgment calls, such as how to distinguish delivery services in case 17.
- **Licence usage.** [The usage index](lib/data/license-usage.json) summarizes 110,325 issued licences from 2025–2026 extracts, including a partial 2026 sample. It provides counts, alternative names and activity classifications where available.
- **Market comparisons.** [The market snapshot](lib/data/market.json) covers 103,863 licences across 17 municipalities in Q2 and Q4 2025. These are two nonconsecutive quarters. The datasets overlap and should never be added together. Issuances may include renewals. They cannot establish demand, profitability or the number of active businesses.
- **Fees.** Rates come from the municipal fee schedule linked in [the fee module](lib/fees.ts). The [category mapping](lib/data/fee-categories.json) covers 505 codes. Other categories are inferred. Estimates use the primary activity and include a possible inspection visit. Other agencies’ fees are excluded. For special categories or area-based calculations above 5,000 m², use [Balady’s calculator](https://apps.balady.gov.sa/Eservices/FeesCalculator).

Yusr cannot issue a licence or establish eligibility. Confirm the activity, current requirements and final price with the responsible authority.

## Run locally

Use Node.js 24 LTS and npm. The production build downloads the Tajawal font from Google Fonts.

```sh
git clone https://github.com/Anas-Aboud/Yusr.git
cd Yusr
npm ci
npm test
npm run dev
```

Open [localhost:3000](http://localhost:3000). **No API key is needed** for local catalog search or the automated tests. Search alone does not select an activity or generate a full plan. Tests use local data and mocked model responses. For a production check, stop the dev server and run `npm run build`, then `npm start`.

To enable AI analysis, copy [.env.example](.env.example) to `.env.local`, set your own `DEEPSEEK_API_KEY` and restart. Check model availability and pricing before enabling it. `DEEPSEEK_MODEL` and `DEEPSEEK_REASONING` are optional. Keep secrets server-side and out of Git. On Vercel, use project environment variables.

## Privacy and operating limits

Read the [Arabic privacy notice and terms](https://yusr-sa.vercel.app/privacy). The catalog search button sends the description to Yusr's server and skips DeepSeek. AI requests can send the description, answers, relevant history and corrections to DeepSeek. Pattern matching masks some identifiers and cannot remove all sensitive information. Plans stay in memory unless you choose to save one. Anyone using the same browser profile can reopen a saved plan, including its description, answers, result, fee inputs and progress. Avoid saving on shared devices. The clear button in the footer removes both browser records, including plans saved by older versions.

The server logs action names, result categories, sources and feedback verdicts to `.data/` locally or function logs on Vercel. The analysis route accepts up to 30 requests per IP per 10 minutes per server instance.

### Reading private usage totals

Vercel Web Analytics estimates visits to the home and privacy pages in production. The tracker removes query strings and fragments from page URLs. It does not send form entries. Browser settings and blockers can affect the estimates.

With Redis connected, open the database's authenticated Data Browser and select the hash `yusr:usage:{YYYY-MM-DD}` for the Riyadh date, including braces. Daily totals expire 30 days after the last update. Only the database administrator needs access. No public API exposes them.

- `active_networks` counts distinct daily IP identifiers submitting valid searches or analyses. Multiple people may share an address, and one person can change networks. Identifiers expire at midnight. Summing days counts repeat visitors again.
- `start`, `search`, `follow_up`, `retry` and `confirm` count actions. Each request also increments one `result_*` and one `source_*` counter. These are different views of the same requests.
- `feedback_correct` and `feedback_incorrect` count submitted ratings. `market_request` includes automatic loads. These counts exclude passive page views and may include automated traffic. A missing day can mean missing data.

### AI usage limits

Yusr allows **10 DeepSeek attempts per IP and 50 total per day** by default. The counters reset at midnight in Riyadh. Each follow-up and retry that calls DeepSeek counts, including failed attempts. Manual confirmations, catalog search, fees and market data use no AI quota. Visitors can still search the catalog after reaching a limit.

Set `YUSR_AI_DAILY_LIMIT_PER_IP` and `YUSR_AI_DAILY_LIMIT` to whole numbers. Set either to `0` to disable AI calls. These limits count requests. Actual cost depends on token usage and provider prices.

**AI calls on Vercel require a shared Redis counter.** Connect a writable database that supports `EVAL` and retains keys until expiry. Redeploy with either the Marketplace pair `KV_REST_API_URL` and `KV_REST_API_TOKEN` or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`. The [quota check](lib/ai-quota.ts) stores a daily total and counts by pseudonymous IP identifier for up to 48 hours. If Redis fails or required credentials are missing, Yusr uses catalog search.

On other hosts set `YUSR_REQUIRE_SHARED_QUOTA=1` to require Redis. Otherwise, without Redis, each process keeps separate counters that reset on restart. Set a spending limit with the provider if available.

## Refresh the snapshots

The raw Balady licence extracts are separate from this repository. Review the expected Arabic column names in [the usage script](scripts/build-license-usage.mjs) and [the market script](scripts/build-market.mjs). Use only trusted files, preferably CSV. The optional XLSX input path uses a SheetJS version with known security advisories.

```sh
npm run update-catalog
npm run build-license-usage -- "/path/to/usage-extracts"
npm run build-market -- "/path/to/quarterly-extracts"
```

Each command replaces its corresponding snapshot. Use complete, non-overlapping inputs for each index. Check dates, duplicate rows, unmatched names and totals before committing. Fee categories and reference cases are maintained separately.
