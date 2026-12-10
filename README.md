# Tradeskill

Skill-swap platform where people teach one skill and learn another.

**Stack:** HTML/CSS/vanilla JS frontend, Node.js + Express API, PostgreSQL (Neon), Cloudinary (image uploads).

## Local run
1. `npm install`
2. Copy `.env.example` to `.env` and set `DATABASE_URL`, `JWT_SECRET`, Cloudinary keys (and optional admin creds).
3. `npm start`
4. Open http://localhost:3000

Tables are created automatically on first start. A default admin is created from `ADMIN_EMAIL` / `ADMIN_PASSWORD`.

## Deploy (GitHub + Vercel + Neon + Cloudinary)
1. Create a Neon Postgres project and copy its connection string.
2. Create a Cloudinary account and copy `Cloud name`, `API Key`, `API Secret` (Dashboard).
3. Push this repo to GitHub.
4. Import the repo in Vercel.
5. In Vercel Project Settings -> Environment Variables, add:
   - `DATABASE_URL` = your Neon connection string
   - `JWT_SECRET` = a long random secret
   - `ADMIN_EMAIL` = admin email
   - `ADMIN_PASSWORD` = strong admin password
   - `CLOUDINARY_CLOUD_NAME` = your Cloudinary cloud name
   - `CLOUDINARY_API_KEY` = your Cloudinary API key
   - `CLOUDINARY_API_SECRET` = your Cloudinary API secret
6. Deploy.

## Notes
- The app runs as a Vercel serverless function (`server.js`) with static assets in `public/`.
- Post images are uploaded to Cloudinary (`tradeskill/` folder) and the secure URL is stored in the database.