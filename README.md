# BTMS — Badminton Tournament Management System

Mobile-first Next.js prototype for badminton personnel tournaments.

## Included
- Thai mobile-first dashboard UI
- Lucide React icons
- Organization logo slots with abbreviation fallback
- Winner (green), loser (red), pending (neutral) match cards
- Knockout bracket layout prototype with SVG connector lines
- Search by organization name and abbreviation
- Scorer modal with demo score controls
- Supabase initial SQL schema
- Vercel-ready Next.js project scaffold

## Run locally
1. Install Node.js 20 or newer.
2. Extract this project.
3. Run `npm install`
4. Run `npm run dev`
5. Open http://localhost:3000

## Deploy to Vercel
1. Push this folder to a new GitHub repository.
2. Import the repository in Vercel.
3. Add environment variables from `.env.example`.
4. Deploy.

## Supabase setup
1. Create a Supabase project.
2. Open SQL Editor and run `supabase/migrations/0001_initial.sql`.
3. Add URL and anon key to Vercel environment variables.
4. Configure Storage buckets for organization logos and import files.

## Important implementation status
This delivery is a runnable frontend prototype and database foundation, not a finished production scoring service. The demo score controls use local React state. Before live operation, implement:
- Supabase Auth and role-aware RLS policies
- Server-side score RPC with transaction + optimistic locking
- Tournament bracket generation and winner advancement RPC
- Custom 15 + 15 scoring validation, tie-break and maximum-score rules
- Team tie aggregation policy (aggregate raw points / pair wins)
- PDF and Excel import parsing, staging preview and explicit confirmation
- Audit log and referee court assignment

The bracket SVG in this prototype demonstrates the visual language; replace it with a data-driven bracket renderer that calculates connector paths from match positions for arbitrary bracket sizes.
