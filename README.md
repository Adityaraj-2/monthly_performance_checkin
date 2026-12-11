# Monthly check-in
Next.js 14 + Supabase (auth, Postgres, RLS) + Anthropic API.

## Setup
1. Create a Supabase project. Run `supabase/schema.sql` in the SQL editor.
2. Auth → URL Configuration: add `http://localhost:3000` (and your production URL) as redirect URLs.
3. `cp .env.example .env.local` and fill in the keys (Supabase URL + anon key, Anthropic key).
4. `npm install && npm run dev`
5. Have everyone sign in once (magic link), then promote managers:
   `update profiles set role = 'manager' where email = 'boss@company.com';`
6. Optional: set real names: `update profiles set full_name = 'Asha Roy' where email = '...';`

## How it works
- Employees: one check-in per month (re-submitting updates it), gets AI coaching notes.
- Managers: team view with completion, ratings, missing people, and an AI team summary.
- Security: Row Level Security means employees only see their own rows; managers see all.
  The AI key stays server-side in `app/api/ai/route.js`, which runs queries as the signed-in user.
