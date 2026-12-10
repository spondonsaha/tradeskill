# Tradeskill

Skill-swap platform where people teach one skill and learn another.

**Stack:** HTML/CSS/vanilla JS frontend, Node.js + Express API, PostgreSQL (Neon).

## Local run
1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `JWT_SECRET` (and optional admin creds).
3. `npm start`
4. Open http://localhost:3000

Tables are created automatically on first start. A default admin is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

## Deploy (GitHub + Vercel + Neon)
1. Create a Neon Postgres project and copy its connection string.
2. Push this repo to GitHub.
3. Import the repo in Vercel.
4. In Vercel Project Settings -> Environment Variables, add:
   - `DATABASE_URL` = your Neon connection string
   - `JWT_SECRET` = a long random secret
   - `ADMIN_EMAIL` = admin email
   - `ADMIN_PASSWORD` = strong admin password
5. Deploy.

## Notes
- The app runs as a Vercel serverless function (`server.js`) with static assets in `public/`.
- Uploaded images use local `/tmp` storage on Vercel and are not persistent. For production, store uploads in object storage (e.g. Vercel Blob/S3/Cloudinary) and save the returned URL.