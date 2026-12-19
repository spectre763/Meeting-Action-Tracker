# Minute — Meeting Action Tracker

Run with Node 22.13+ and npm. Install with `npm ci`, launch with `npm run dev` and open the local URL printed by the dev server. Run `node --test actions.test.mjs` and `npx tsc --noEmit` before `npm run build`. The Vinext build targets Cloudflare Workers.

## Quick demo

Select Try sample notes, extract tasks, review their fields and add them. Click a card to edit its owner, date or status, or drag it to another column. Reload and check History. The first import replaces the sample cards. Manual tasks stay on the board.

## How it works

- app/page.tsx stores tasks and meeting history in this browser under minute.v1. No shared database or account sync. Clearing browser data removes the board.
- app/api/extract/route.ts accepts up to 12,000 characters and the browser's local date. Set OPENAI_API_KEY as a server-side Worker secret to enable model extraction. Never commit keys. With a key, notes go to OpenAI. Configure rate limits and spending controls before enabling on a public instance.
- lib/actions.mjs runs on missing key, timeout or invalid model output and in the browser if the route fails. Rules recognize common action verbs, assignments, status markers and dates. Numeric slash dates use day/month. Weekdays resolve to the next matching day including today. Ambiguous wording and multiple actions in a sentence may need correction in review.

## Model selection

The browser checks Gemini Nano at extraction time and tries it first. If structured generation fails, it can retry once with a plain JSON prompt. If Nano is unavailable or fails, the server tries GPT-4o mini with strict JSON schema when configured. Supported browsers can show an Enable Gemini Nano button for an optional large model download. Extraction remains available during setup. If neither model works, the rule parser supplies the review list. Review labels identify the actual source. Successful local extraction keeps notes on device. Fallback sends the notes to the application API. The local model requires no user API token. Model tests use simulated providers.
