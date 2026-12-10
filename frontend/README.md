# Headlines frontend

The private React/Vite dashboard reads RSS headline metadata from Supabase after your Supabase sign-in. Its daily UPSC/BPSC briefing calls Ollama on this computer; headline data is not sent to a hosted model.

## Local setup

1. Disable new sign-ups in Supabase Auth and create your account under **Authentication → Users**.
2. Run the SQL migrations from the root README in timestamp order. The final migration requires authentication and enables PIB, The Hindu, and The Indian Express study feeds.
3. Copy `frontend/.env.example` to `frontend/.env.local` and set the Supabase URL and public key. Never put the service-role key in a `VITE_` variable.
4. Install Ollama and pull a local model, for example `ollama run qwen3.5:4b`.
5. From the project root, run `npm --prefix frontend ci` and `npm run dev`, then sign in.

The dashboard and local briefing do not need Vercel. GitHub Actions runs the collector using `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` repository secrets. The optional root `/api` serverless endpoints are not used in this personal local setup.
