# Garmin sleep sync for Astrea (one-time setup, about 10 minutes)

Astrea can read last night's Garmin sleep score and adjust the day's workout. Garmin doesn't let
web pages call it directly, so a tiny free "relay" sits in between. It holds your Garmin key, so
the key never sits in the app or on GitHub.

You need: a computer browser (easiest), your Garmin Connect login, and a free Cloudflare account.

## 1. Make a Garmin Personal API key

1. On a computer, sign in at https://connect.garmin.com/app/settings/personalApiToken
2. Click **Create Key**, accept the terms, pick an expiry (one year is least hassle), click **Create**.
3. Copy the key somewhere safe for the next few minutes. Garmin shows it only once.
   Treat it like a password: don't send it to anyone (including in chat).

## 2. Create the relay on Cloudflare

1. Make a free account at https://dash.cloudflare.com/sign-up (or sign in).
2. Go to **Workers & Pages** > **Create** > **Create Worker**. Name it `astrea-garmin`, click **Deploy**.
3. Click **Edit code**. Delete everything in `worker.js` and paste in the whole contents of
   `garmin-relay/worker.js` from this repo:
   https://github.com/thomaslime112/astrea/blob/main/garmin-relay/worker.js
   Click **Deploy**.
4. Copy the Worker's address, e.g. `https://astrea-garmin.yourname.workers.dev`.

## 3. Give the relay its two secrets

In Cloudflare: your Worker > **Settings** > **Variables and Secrets** > **Add**, type **Secret**:

| Name | Value |
|---|---|
| `GARMIN_KEY` | the Garmin key from step 1 |
| `ASTREA_KEY` | the access code from Astrea: settings (gear) > **Garmin sleep sync** > **Copy** |

Click **Deploy** (or Save) after adding them.

## 4. Connect Astrea

In Astrea: gear > **Garmin sleep sync** > paste the Worker address > **Connect and test**.
It should say "Connected" and show last night's score.

From then on, Astrea checks Garmin each time you open it. If the watch hasn't synced yet,
open Garmin Connect to sync, then reopen Astrea, or just type the score in.

## When the Garmin key expires

Garmin emails about a week before. Make a new key (step 1) and replace `GARMIN_KEY` (step 3).
Nothing changes in Astrea.

## If something goes wrong

Astrea shows the relay's error message:
- **wrong access code**: `ASTREA_KEY` doesn't match the code in Astrea. Copy it again.
- **Garmin key rejected**: the key was mistyped, deleted, or expired. Make a new one.
- **relay not set up**: a secret is missing.
- **Connected, but no score**: the watch hasn't synced last night's sleep to Garmin Connect yet.
