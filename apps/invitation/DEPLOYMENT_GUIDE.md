# STARVNT INVITE — Production Deployment Guide

This application is prepared for containerized production deployment (Cloud Run, Docker, Railway, Render, or Kubernetes). Do **not** deploy publicly until real production secrets are configured.

## 1. Required Production Environment Variables

Copy `.env.example` to `.env` (or configure secret manager equivalents):

- `NODE_ENV=production`
- `PORT=3000`
- `APP_URL=https://starvnt.com` (your canonical HTTPS origin)
- `DATABASE_URL` — PostgreSQL connection string in production (switch `datasource db` provider in `prisma/schema.prisma` to `postgresql` and run `npx prisma migrate deploy`)
- `JWT_SECRET` — 64+ character cryptographically random hex string
- `GEMINI_API_KEY` — Server-side Google Gemini API key (enables Aura+ AI chat, `gemini-3.5-transcribe`, translation, and concierge)
- `CORS_ORIGINS=https://starvnt.com`

## 2. Optional External Integrations (Honest Gating)

- **Google OAuth**: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`
- **Mobile OTP / SMS**: `OTP_PROVIDER`, `OTP_PROVIDER_API_KEY`, `OTP_SENDER_ID`
- **SMTP Transactional Email**: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`
- **Cloud Object Storage (S3 / Cloudinary)**: `STORAGE_ADAPTER`, `AWS_S3_BUCKET` / `CLOUDINARY_*` (defaults to local `./uploads` volume)
- **Payment Gateway**: `PAYMENT_PROVIDER`, `PAYMENT_API_KEY`, `PAYMENT_API_SECRET`, `PAYMENT_WEBHOOK_SECRET`

## 3. Build & Run Locally in Production Mode

```bash
npm ci
npx prisma generate
npx prisma db push
npm run build
npm start
```

## 4. Docker Build & Run

```bash
docker build -t starvnt-invite:latest .
docker run -p 3000:3000 --env-file .env starvnt-invite:latest
```

## 5. Health Check & Monitoring

- Configure container readiness/liveness probes against `GET /healthz`.
- Runtime errors are recorded in `SystemErrorLog` and visible in Super Admin (`/admin`).
