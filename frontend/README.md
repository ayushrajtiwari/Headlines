# Headlines frontend

The React/Vite dashboard reads public article metadata from Supabase and calls the root `/api` functions for status and source administration.

## Local setup

1. From the project root, copy `frontend/.env.example` to `frontend/.env.local`.
2. Set `VITE_SUPABASE_URL` and the public anon/publishable key. Never place a service-role key in a `VITE_` variable.
3. Run `npm --prefix frontend ci` and `npm run dev` from the project root.

The dashboard can read articles with Vite alone. Status and administration need the serverless API, which can be run locally through `vercel dev` after linking the project and configuring the server-only variables described in the root README.