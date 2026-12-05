# My Tasks

Personal, minimalist task manager hosted on Cloudflare Pages (`https://my-tasks-8s3.pages.dev/`) backed by Cloudflare KV (`TASKS_KV`), with automated email reminders to `kabir.rao@gmail.com`.

## Features

- **Smart Views & Morning Focus Banner**:
  - **Focus** view surfaces **Overdue**, **Due Today**, and **Pinned / High-Priority** tasks at the top so nothing slips through the cracks.
  - Dedicated tabs for **Today**, **Overdue**, **Upcoming**, **All**, and **Done**.
  - One-click **Move overdue → Today** button when tasks pile up.
- **Due Dates, Specific Reminder Times & Snoozing**:
  - Quick **Today** / **Tomorrow** chips + custom date & time pickers.
  - Click the clock icon (or due badge) on any task to **Snooze** (`+1 hour`, `Tonight 6 PM`, `Tomorrow 9 AM`, `Next Week`) or edit title/priority/schedule inline.
  - **Recurring tasks** (`Daily`, `Weekdays`, `Weekly`, `Monthly`) automatically roll forward when checked off.
- **Automated Email Reminders (`kabir.rao@gmail.com`)**:
  - **Daily Morning Brief** (default 9:00 AM `Asia/Kolkata`) summarizing overdue, due-today, and pinned tasks.
  - **Due-Time & Snooze Alerts** sent automatically when a task's reminder time arrives.
  - **Email summary now** button in the app banner for an instant inbox checklist anytime.

---

## 1-Minute Email Setup

Because Cloudflare Pages doesn't send Gmail directly without your permission, connect **either** of these free options inside the app by clicking **Setup Email Reminders** (top-right):

### Option A: Gmail Relay via Google Apps Script (Recommended — 100% Free, No Third-Party Signup)
1. Open [script.new](https://script.new) while signed into your Google account.
2. Replace the editor contents with:
   ```javascript
   function doPost(e) {
     const d = JSON.parse(e.postData.contents);
     MailApp.sendEmail({ to: d.to, subject: d.subject, htmlBody: d.html, body: d.text });
     return ContentService.createTextOutput(JSON.stringify({ ok: true }))
       .setMimeType(ContentService.MimeType.JSON);
   }
   ```
3. Click **Deploy → New deployment**, choose type **Web app**, set:
   - **Execute as**: *Me*
   - **Who has access**: *Anyone*
4. Copy the Web App URL (`https://script.google.com/macros/s/.../exec`), open your Tasks app → **Setup Email Reminders**, paste the URL, and click **Send Test Email**.

### Option B: Resend API (Free Tier — 100 emails/day)
1. Sign up at [resend.com](https://resend.com) using `kabir.rao@gmail.com`.
2. Create an API key (`re_...`) — no custom domain setup needed when emailing your own signup address.
3. Open **Setup Email Reminders** → **Resend API Key**, paste the key, and click **Send Test Email**.

---

## How Background Scheduling Works

Cloudflare Pages Functions only run on HTTP requests, so `.github/workflows/reminders.yml` runs automatically on GitHub Actions (`*/15 * * * *`) and pings `https://my-tasks-8s3.pages.dev/api/remind` to dispatch any due task alerts and your morning digest.

> **Cloudflare Access Note**: If your site `https://my-tasks-8s3.pages.dev` is behind Cloudflare Zero Trust / Access login, add a **Bypass** policy in Cloudflare Zero Trust for the path `/api/remind` (and optionally set a `CRON_SECRET` environment variable in both Cloudflare Pages and GitHub Repo Secrets) so GitHub Actions can trigger reminders without interactive login.
