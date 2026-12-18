# Ambika Store — Hostinger Deployment Guide

This package contains the complete **Ambika Store** e-commerce platform (React + Vite frontend + Express Node.js backend + UPI 90-second verified checkout + Customer Accounts + Owner Administrator Portal with mandatory 2FA).

> **Important Hosting Requirement:**  
> Because this platform runs secure server-side APIs (Owner Admin authentication & 2FA, Customer order isolation, UPI payment verification & webhooks, delivery calculation), deploy it on **Hostinger Node.js Web App hosting** (Business / Cloud / VPS plan). Static-only `public_html` hosting cannot run the Node.js backend.

---

## Step 1: Upload & Extract on Hostinger

1. Log in to **Hostinger hPanel**.
2. Go to **Websites** -> **Manage** -> **Files** -> **File Manager** (or SSH / Git).
3. Upload `ambika-store-hostinger.zip` into your Node.js application directory and extract all files.

---

## Step 2: Configure Environment Variables

Create a `.env` file (or add variables in Hostinger **Node.js -> Environment Variables**):

```env
NODE_ENV=production
PORT=3000
APP_URL=https://yourdomain.com

# Generate a strong random 64-character secret for OTP/session HMAC signing:
AMBIKA_SERVER_SECRET=replace-with-a-long-random-64-char-secret

# Store Official UPI Details
STORE_UPI_ID=yourstore@okicici
STORE_UPI_NAME=Ambika Store

# Optional Email OTP Service for Owner Admin 2FA & Forgot Password (choose Resend OR SMTP)
RESEND_API_KEY=
SMTP_HOST=
SMTP_PORT=587
SMTP_USER=
SMTP_PASS=
SMTP_FROM="Ambika Store Security <no-reply@yourdomain.com>"

# Optional Automated Payment Gateway & WhatsApp Cloud API
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=
CASHFREE_APP_ID=
CASHFREE_SECRET_KEY=
WHATSAPP_ACCESS_TOKEN=
WHATSAPP_PHONE_NUMBER_ID=
GOOGLE_MAPS_API_KEY=
```

---

## Step 3: Install & Start on Hostinger

### Option A: Hostinger Node.js Web App (hPanel)
1. Set **Node.js version** to **20.x** or **22.x** (22 LTS recommended).
2. Set **Application Startup File** to:
   - `dist-server/server.mjs` (pre-built inside this ZIP; compatible with all Node 18/20/22 LTS!)
3. Run dependency installation (`npm install --omit=dev`, or `npm install && npm run build:hostinger` if rebuilding from source).
4. Start/Restart the Node.js application.

### Option B: Hostinger VPS (Ubuntu / PM2 + Nginx)
```bash
npm install
npm run build:hostinger
pm2 start dist-server/server.mjs --name ambika-store
pm2 save
```
Configure Nginx reverse proxy from port `80/443` (with SSL) to `http://127.0.0.1:3000` passing `X-Forwarded-Proto` and `X-Forwarded-Host` headers.

---

## Step 4: Authorize Your Public Domain in Firebase Console

1. Open **Firebase Console** -> select your project -> **Authentication** -> **Settings** -> **Authorized domains**.
2. Click **Add domain** and add your Hostinger domain (e.g., `yourdomain.com` and `www.yourdomain.com`).
3. Under **Authentication -> Sign-in method**, ensure both **Google** and **Email/Password** are enabled so customers can register, verify emails, and sign in.

---

## Step 5: First-Time Owner Admin Setup on Your Public Domain

1. Visit `https://yourdomain.com/admin`.
2. Complete the **Initial Owner Setup** (Verify official email -> create Admin ID & 12+ char password -> scan Authenticator App QR code).
3. Once completed, initial setup locks automatically and your Owner Dashboard is protected by encrypted `HttpOnly` cookies + mandatory 2FA.
