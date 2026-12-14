# TEAM HUB V2 — Vercel & Vercel Blob Deployment Guide

TEAM HUB V2 is a global shared team collaboration platform backed by **Vercel Serverless Functions** and **Vercel Blob** private object storage—with **zero Firebase, Supabase, SQL, or NoSQL databases**.

---

## 1. Prerequisites

- A [Vercel](https://vercel.com) account with a project connected to this repository.
- Node.js 20+ (Node 22 recommended).

---

## 2. Connect Vercel Blob Storage

1. Open your project in the **Vercel Dashboard**.
2. Go to the **Storage** tab → click **Create Database / Store** → select **Blob**.
3. Create a **Private** Blob Store (recommended so raw Blob URLs cannot be accessed without server-side authentication).
4. Link the Blob Store to your project environments (`Production`, `Preview`, `Development`).
5. Vercel automatically populates the server-side `BLOB_READ_WRITE_TOKEN` environment variable.

> **Security Rule:** Never prefix `BLOB_READ_WRITE_TOKEN` or `SESSION_SECRET` with `VITE_`. They must remain strictly server-side environment variables accessed only inside `/api/*` and `/server/*`.

---

## 3. Configure Environment Variables

In **Vercel Project Settings → Environment Variables**, configure:

| Variable | Required | Description |
| :--- | :---: | :--- |
| `BLOB_READ_WRITE_TOKEN` | **Yes** | Automatically injected when you link a Vercel Blob store. Enables global shared object storage across all devices. |
| `SESSION_SECRET` | **Yes** | A cryptographically random secret (at least 32 characters, e.g. `openssl rand -hex 32`) used to sign and verify `HttpOnly` session cookies and Bearer tokens via HMAC-SHA256. |
| `APP_BASE_URL` | Recommended | Your production domain (e.g. `https://your-team-hub.vercel.app`) used to build QR code invite URLs. |
| `ENCRYPTION_KEY_VERSION` | Optional | Defaults to `1`. Tracks the active client-side Web Crypto Team Vault key schema version. |

---

## 4. Shared Object Storage Layout

Every team read and write goes through authenticated serverless endpoints (`/api/teams/*`) and persists structured versioned JSON documents in Vercel Blob under:

```text
team-hub/
  directory/
    team-index.json
  teams/
    {TEAM_ID}/
      team.json
      members.json
      projects.json
      tasks.json
      expenses.json
      activity.json
      collab.json
  backups/
    {TEAM_ID}/
      backup-{ISO_TIMESTAMP}.json
```

When `BLOB_READ_WRITE_TOKEN` is **not** set (such as local development or preview sandboxes), the backend automatically falls back to a server-side shared vault directory (`os.tmpdir()/teamhub-v2-shared-blob`) preserving the exact same JSON schema, revision tracking, and concurrency semantics.

---

## 5. Deploy to Vercel

```bash
npm install
npm run build
```

Push to your connected Git branch or deploy with Vercel CLI:

```bash
npx vercel --prod
```

`vercel.json` routes `/api/(.*)` to `/api/[...route].ts` and serves the built React SPA from `dist/` for all frontend routes.

---

## 6. Post-Deployment Verification Checklist

1. Visit `GET https://your-domain.vercel.app/api/health` and confirm `"storageProvider": "vercel-blob"`.
2. On **Device A**, create a team (e.g. `INVICTUS`) with leader approval enabled and copy the 6-digit joining code (and save your one-time Management Recovery Credential).
3. On **Device B** (different browser or phone), open **Join Team**, enter the 6-digit code, verify only safe public preview fields appear, and submit a joining request.
4. On **Device A**, approve the request in **Members** — **Device B** unlocks authorized workspace access automatically.
5. Add a task on **Device A** and verify it appears on **Device B** after automatic sync (or clicking **Sync Now**).
6. Reload both browsers and verify sessions and shared team records persist cleanly.
