# MVEMS Deployment Guide

## 1. Local Production Test (Docker)
Ensure you have Docker and Docker Compose installed.

```bash
export JWT_SECRET=your_secure_secret
docker-compose up --build
```

## 2. VPS Deployment (Full Real-Time WebSockets + Docker)
1. **Server Setup**: Install Docker and Docker Compose on your VPS (or Railway/Render/Fly.io).
2. **Clone Repo**: `git clone https://github.com/timubin/mvems-platform.git`
3. **Config**: Set PostgreSQL, Redis, JWT, and Payment variables in `.env`.
4. **Launch**: `docker-compose up -d`
5. **SSL/Reverse Proxy**: Use Nginx with Certbot (Let's Encrypt) with WebSocket upgrade headers enabled.

## 3. Vercel Multi-service Project
- Deploy the repository root (`./`) using the included root `vercel.json`.
- Frontend is routed at `/`.
- Backend is routed at `/_/backend`.
- Note: On Vercel Serverless, persistent Socket.io WebSocket connections are unavailable, so the frontend automatically falls back to 5-second live polling (`RT-07`). For full WebSocket push (<100ms), host the backend on Docker / Railway / Render and point `NEXT_PUBLIC_API_URL` to it.

### Required Environment Variables in Vercel
- **Backend / Root Service:**
  - `DATABASE_URL`: PostgreSQL connection string (Neon / Supabase / RDS)
  - `REDIS_URL`: Redis connection string (Upstash / Redis Cloud)
  - `JWT_SECRET`: secure random string
  - `JWT_REFRESH_SECRET`: secure random string
  - `CORS_ORIGIN`: your Vercel URL (e.g. `https://mvems-platform.vercel.app`)
  - `FRONTEND_URL`: your frontend base URL (e.g. `https://mvems-platform.vercel.app`)
  - `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` (optional; callback: `https://<domain>/_/backend/auth/oauth/google/callback`)
  - `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` (optional; callback: `https://<domain>/_/backend/auth/oauth/github/callback`)
  - `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` (optional for Stripe payments)
  - `SSLCOMMERZ_STORE_ID` / `SSLCOMMERZ_STORE_PASSWD` / `SSLCOMMERZ_SANDBOX` (optional for BD payments)
  - `SMTP_HOST` / `SMTP_PORT` / `SMTP_USER` / `SMTP_PASS` (optional for password reset & notification emails)
- **Frontend:**
  - `NEXT_PUBLIC_API_URL`: optional in multi-service mode (defaults to `/_/backend`)
  - `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`: optional for Stripe Elements checkout

## 4. Production Database Setup
```bash
cd backend
npx prisma db push
npx prisma db seed
```
