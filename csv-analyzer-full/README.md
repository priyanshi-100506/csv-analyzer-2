# CSV Analyzer (Full project: UI + API)

This project contains:
- `public/` — frontend UI (Tailwind, Chart.js, PapaParse)
- `api/` — Vercel-compatible serverless API (`/api/analyze`)
- `package.json` — dependencies for serverless functions (axios)

## Quick deploy to Vercel

1. Create a new Vercel project and connect this repository (or drag & drop ZIP).
2. In **Project Settings → Environment Variables** add:
   - `HF_API_KEY` = your Hugging Face token (starts with `hf_...`) **(optional)**
   - `HF_API_URL` = your model inference URL, e.g. `https://api-inference.huggingface.co/models/<user>/<model>` **(optional)**
3. Deploy. Open site and upload CSV.

If you don't provide HF env vars, the API returns a simple automatic summary and computed statistics.

## Run locally (for testing)

Vercel serverless functions won't run directly with `node` unless you use a server adapter.
To test locally quickly, you can use `vercel dev` (install Vercel CLI) or run a small Express wrapper.

### Using Vercel CLI
- Install: `npm i -g vercel`
- Run: `vercel dev`

### Using local Express (example)
You can create a small Express server that imports `api/analyze.js` logic or use the `vercel dev` approach.

## Notes
- The API attempts to call the Hugging Face Inference API to generate structured JSON. Different models format responses differently; if you get parse errors, paste one sample HF response and I will adapt the parser.
- The frontend uses PapaParse to parse CSV client-side and posts rows to `/api/analyze`.
