# Shelf: inventory and platform returns

Track products, listings and returns for Amazon, Flipkart, Meesho, Myntra and JioMart. All data is entered by hand; no marketplace APIs.

## Stack
Next.js 16, React 19, Tailwind 4, Drizzle ORM, PostgreSQL (Supabase), Netlify.

## Run locally
1. Install Node.js 22 and PostgreSQL.
2. `npm install`
3. Copy `.env.example` to `.env.local` and set `DATABASE_URL` (local example: `postgresql://postgres:postgres@127.0.0.1:5432/app_db`).
4. Run `supabase.sql` on the empty database.
5. `npm run dev`, then open http://localhost:3000

## Deploy (Supabase + Netlify)
1. Create a Supabase project. In SQL Editor, run `supabase.sql` (empty database only).
2. Copy the Transaction pooler connection string (Connect button, port 6543).
3. Push this folder to a private GitHub repo.
4. In Netlify, import the repo.
5. Add environment variables, then deploy.

| Variable | Value |
|---|---|
| `DATABASE_URL` | Supabase pooler string |
| `APP_USER` | Login name |
| `APP_PASSWORD` | Long password (plain letters and numbers) |
| `SEED_SAMPLE` | Optional. `true` loads sample data into an empty database |

## Returns
Log each return with listing, order ID, AWB, type (RTO or platform return) and quantity. Setting it to **Restocked** adds the quantity back to stock once and locks the return. Listings with returns cannot be deleted.

## Scripts
`npm run dev`, `npm run build`, `npm start`, `npm run lint`, `npm run typecheck`

## Limits
- One shared login.
- Free tiers have usage caps; idle Supabase free projects get paused.
- CSV export covers listings only.
