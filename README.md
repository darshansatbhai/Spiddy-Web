<div align="center">
  <img src="drop/static/drop/images/spiderman.png" alt="Spiddy Web Drop Logo" width="110"/>

  <h1>Spiddy Web Drop</h1>

  <p><b>A fast, private, zero-account web suite for sharing files up to 2&nbsp;GB with a 6-digit PIN, optional browser-side encryption, and live ephemeral rooms.</b></p>

  <p>
    <a href="https://github.com/darshansatbhai/Spiddy-Web/stargazers" style="text-decoration:none;"><img src="https://img.shields.io/github/stars/darshansatbhai/Spiddy-Web?style=flat-square&color=e3b341" alt="GitHub Stars"></a>
    <a href="LICENSE" style="text-decoration:none;"><img src="https://img.shields.io/github/license/darshansatbhai/Spiddy-Web?style=flat-square&color=28a745" alt="License"></a>
    <a href="https://spiddy-web.vercel.app/" style="text-decoration:none;"><img src="https://img.shields.io/badge/Website-Live-brightgreen?style=flat-square" alt="Website"></a>
    <a href="https://spiddy-web.vercel.app/security/" style="text-decoration:none;"><img src="https://img.shields.io/badge/Encryption-AES--256--GCM-E11D2E?style=flat-square" alt="AES-256-GCM"></a>
  </p>

  <table style="margin: 0 auto; border-collapse: collapse; border: none;">
    <tr>
      <td align="center" style="padding: 12px; border: none;">
        <a href="https://spiddy-web.vercel.app/upload/" style="text-decoration:none;">
          <img src="https://img.shields.io/badge/Open_Live_App-SpiddyWeb-E11D2E?style=for-the-badge&logo=vercel&logoColor=white" alt="Open Live App" width="210"/>
        </a>
      </td>
      <td align="center" style="padding: 12px; border: none;">
        <a href="https://spiddy-web.vercel.app/security/" style="text-decoration:none;">
          <img src="https://img.shields.io/badge/Security_Model-Inspect-18181B?style=for-the-badge&logo=github&logoColor=white" alt="Security Model" width="210"/>
        </a>
      </td>
    </tr>
  </table>
</div>

---

## Overview

**Spiddy Web Drop** is built for the moments when you just need to move a file across devices — without installing an app, creating an account, or handing over your email. Drop a file, share the generated **6-digit PIN** (or QR code), and let it automatically self-destruct when it expires or after a single download.

It also includes **Spider-Verse Rooms** (ephemeral group chat with file drops and voice notes), **Web-Slinger P2P** (direct browser-to-browser transfer), and an editorial **Spider-Verse Noir** interface featuring a floating Liquid Glass tab bar, slide-to-confirm actions, heavy mobile haptics, and smooth scroll-linked animations.

---

## Table of Contents

- [Overview](#overview)
- [Screenshots](#screenshots)
- [Features](#features)
- [Why Spiddy?](#why-spiddy)
- [Installation & Setup](#installation--setup)
- [REST API Endpoints](#rest-api-endpoints)
- [Community & Support](#community--support)
- [Support the Project](#support-the-project)
- [Contributors](#contributors)

---

## Screenshots

<div align="center">
  <img src="drop/static/drop/images/og-preview.jpg" alt="Spiddy Web Drop Banner" width="760"/>
</div>

<br>

<div align="center">
  <table style="margin: 0 auto; border-collapse: collapse;">
    <tr>
      <td align="center" style="padding: 14px; border: none;">
        <b>Slide to Upload</b><br><br>
        <img src="docs/screenshots/upload.png" alt="Upload Page with Liquid Glass Slider" width="340"/>
      </td>
      <td align="center" style="padding: 14px; border: none;">
        <b>Receive by 6-Digit PIN</b><br><br>
        <img src="docs/screenshots/receive.png" alt="Receive Page PIN Entry" width="340"/>
      </td>
    </tr>
  </table>
</div>

---

## Features

<details>
<summary><b>File Transfers & Drops</b></summary>
<br>

- **Up to 2 GB Transfers** — Direct Cloudflare R2 presigned/multipart uploads with automatic chunked fallback.
- **Multi-File Auto-Zipping** — Select or drag multiple files and Spiddy bundles them into a single `.zip` drop in the browser via JSZip.
- **Selected Files Manager** — Preview queued files, check sizes, and remove individual items before uploading.
- **Inline Live Preview** — Preview images, videos, audio, PDFs, and text files before downloading.
- **QR Code & Direct Links** — Share via 6-digit PIN, direct link, or scan the generated QR code on another device.

</details>

<details>
<summary><b>Liquid Glass UI & Tactile UX</b></summary>
<br>

- **Floating Liquid Glass Tab Bar** — Persistent frosted glass bar (`Home`, `Rooms`, `Upload`, `Download`) with optical backdrop layering, traveling spring lens, and swipe-to-scrub switching.
- **Slide to Confirm Controls** — Draggable `Slide to upload document` and `Slide to download` tracks with progressive resistance detents and spring snap-back on validation error.
- **Heavy Haptic Feedback** — Multi-pulse `navigator.vibrate()` patterns on Android, Taptic switch fallback on iOS Safari, and subtle visual recoil on desktop.
- **On-Scroll Motion & Guided Tour** — Top scroll progress hairline, GPU-accelerated `IntersectionObserver` reveals, reactive tab bar micro-dip, and a first-time spotlight tour (replayable via `?`).

</details>

<details>
<summary><b>Spider-Verse Rooms & Web-Slinger P2P</b></summary>
<br>

- **Ephemeral Group Rooms** — Create or join real-time chat rooms over WebSockets (Django Channels + Redis) using a 6-character room code.
- **Voice Notes & Reactions** — Record voice notes with playback speed toggles (`1x`/`1.5x`/`2x`), reply to messages, react with emojis, and drop files inline.
- **Web-Slinger P2P** — Stream large files directly browser-to-browser without intermediate cloud storage.
- **Installable PWA** — Add SpiddyWeb to your Android or iOS home screen for full-screen access.

</details>

<details>
<summary><b>Security & Privacy</b></summary>
<br>

- **Optional Browser-Side E2E Encryption** — Encrypt files locally using native Web Crypto `AES-256-GCM` before upload. The decryption key stays in the `#k=...` URL fragment, which browsers never send to the HTTP server.
- **Passcode Protection** — Add an optional drop password hashed with Django's PBKDF2 password hasher.
- **Auto Self-Destruct & One-Time Mode** — Choose `1h`, `6h`, `24h`, or `7d` expiry, or purge immediately after the first download.
- **Abuse & Brute-Force Protection** — Rate limiting, 5-attempt PIN lockout, and executable file extension blocking.
- **Transparent Architecture** — Full breakdown of what Spiddy can and cannot see lives at [`/security/`](https://spiddy-web.vercel.app/security/) and in [SECURITY.md](SECURITY.md).

</details>

---

## Why Spiddy?

| Feature | Spiddy | Blip | WeTransfer |
| :--- | :--- | :--- | :--- |
| App install needed | **No (browser)** | Yes (both devices) | No |
| Account / email | **Never** | Required | Email / login |
| Receiver can download later | **Yes (6-digit PIN)** | Both must be online | Yes (link) |
| Browser-side E2E (`#k=`) | **Optional AES-256** | In-transit TLS | Server-side |
| One-time burn delete | **Yes** | N/A (direct) | No |
| Open source | **Yes (GitHub)** | No | No |
| Best for | Quick anonymous drops | Huge direct app sends | Client email links |

---

## Installation & Setup

### Requirements
- **Python 3.11+** (Vercel runtime uses 3.12)
- **Node.js 18+** (only if rebuilding Tailwind CSS)
- Optional: **PostgreSQL**, **Redis**, and **Cloudflare R2** credentials (defaults to SQLite + local storage in dev)

### Quick Start

1. **Clone the repository**
   ```bash
   git clone https://github.com/darshansatbhai/Spiddy-Web.git
   cd Spiddy-Web
   ```

2. **Install Python dependencies**
   ```bash
   pip install -r requirements.txt
   ```

3. **Configure environment**
   ```bash
   cp .env.example .env
   ```

4. **Run migrations & start the server**
   ```bash
   python manage.py migrate
   python manage.py runserver 0.0.0.0:8000
   ```
   Open `http://127.0.0.1:8000` in your browser.

5. **Rebuild Tailwind CSS *(optional, after template changes)***
   ```bash
   npm install
   npm run build:css
   python manage.py collectstatic --noinput
   ```

### Docker Setup

Run the full stack (Django + PostgreSQL + Redis) via Docker Compose:

```bash
docker-compose up --build
```

<details>
<summary><b>Architecture details</b></summary>
<br>

```text
┌───────────────────────────┐          HTTPS / WSS          ┌───────────────────────────┐
│     Browser / PWA UI      │◄─────────────────────────────►│     Django Backend        │
│   (Templates + VanillaJS) │                               │  (WSGI/Vercel • ASGI)     │
│                           │                               │                           │
│  • Liquid Glass Tab Bar   │                               │  • FileDrop & PIN Engine  │
│  • SlideToConfirm Physics │                               │  • Channels + Redis Rooms │
│  • Web Crypto AES-256-GCM │                               │  • Rate Limit & Lockout   │
│  • Heavy Haptics Engine   │                               │  • WhiteNoise Static      │
└────────────┬──────────────┘                               └────────────┬──────────────┘
             │                                                           │
             │       Direct Presigned / Multipart PUT (Optional)         │
             └───────────────────► ┌─────────────────────┐ ◄─────────────┘
                                   │  Cloudflare R2 /    │
                                   │  PostgreSQL / Redis │
                                   └─────────────────────┘
```

</details>

---

## REST API Endpoints

| Endpoint | Method | Description |
| :--- | :--- | :--- |
| `/upload/` | `POST` | Upload single or chunked file payloads. |
| `/upload/presign/` | `POST` | Request direct Cloudflare R2 presigned upload URL(s). |
| `/receive/` | `POST` | Validate a 6-digit PIN and optional passcode. |
| `/file/{pin}/download/` | `GET` | Stream raw file binary attachment (purges on one-time mode). |
| `/security/` | `GET` | Transparency & encryption architecture page. |
| `/docs/` | `GET` | Interactive user & API documentation page. |

---

## Community & Support

Found a bug, security issue, or have a feature idea? Reach out anytime!

<div align="center">
  <table style="margin: 0 auto; border-collapse: collapse; border: none;">
    <tr>
      <td align="center" style="padding: 15px; border: none;">
        <a href="https://github.com/darshansatbhai/Spiddy-Web/issues" style="text-decoration:none;"><img src="https://img.shields.io/badge/GitHub-Issues-181717?style=for-the-badge&logo=github" alt="GitHub Issues"/></a>
      </td>
      <td align="center" style="padding: 15px; border: none;">
        <a href="mailto:darshansatbhai38@gmail.com" style="text-decoration:none;"><img src="https://img.shields.io/badge/Email-Support-D14836?style=for-the-badge&logo=gmail" alt="Email Support"/></a>
      </td>
    </tr>
  </table>
</div>

---

## Support the Project

If Spiddy Web Drop has been useful to you, consider starring the repo or connecting with me.

<div align="center">
  <table style="margin: 0 auto; border-collapse: collapse; border: none;">
    <tr>
      <td align="center" style="padding: 15px; border: none;">
        <a href="https://github.com/darshansatbhai/Spiddy-Web" style="text-decoration:none;"><img src="https://img.shields.io/badge/GitHub-darshansatbhai-181717?style=for-the-badge&logo=github" alt="GitHub"/></a>
      </td>
      <td align="center" style="padding: 15px; border: none;">
        <a href="https://www.linkedin.com/in/darshan-satbhai-212600423" style="text-decoration:none;"><img src="https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge&logo=linkedin" alt="LinkedIn"/></a>
      </td>
      <td align="center" style="padding: 15px; border: none;">
        <a href="https://www.instagram.com/darshaan_satbhai" style="text-decoration:none;"><img src="https://img.shields.io/badge/Instagram-Follow-E4405F?style=for-the-badge&logo=instagram" alt="Instagram"/></a>
      </td>
    </tr>
  </table>
</div>

---

## Contributors

A huge thank you to everyone who has helped improve Spiddy Web Drop!

<div align="center">
  <a href="https://github.com/darshansatbhai/Spiddy-Web/graphs/contributors">
    <img src="https://contrib.rocks/image?repo=darshansatbhai/Spiddy-Web" alt="Contributors" />
  </a>
</div>

---

<div align="center">
  <p>Licensed under the <a href="LICENSE">MIT License</a>.</p>
  <p>Developed with ❤️ by Darshan Satbhai</p>
</div>
