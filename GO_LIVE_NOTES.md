# Going live

The earlier notes in this file described the old demo (Stripe, `/api/...` webhooks) and no longer apply.

- What you need to provide, step by step: `sport-backend/docs/superpowers/OWNER-TODO.md`
- Deploying the API: `sport-backend/docs/DEPLOYMENT.md`
- Hosting the shop: `docs/HOSTING.md`

## Checklist after the December 2026 admin update

All of these are free.

1. **Backend deploy:** redeploy the API so the new tables are created (`customer_notes`, `audit_log`, `product_reviews`). The migrate step runs on start; check the deploy log for "migrations applied".
2. **Firebase → Authentication → Sign-in method:** turn on **Email/Password**.
3. **Vercel → Settings → Environment Variables:** add `VITE_AUTH_PHONE=false` (hides SMS sign-in until Firebase billing is on), then redeploy.
4. **Try it on your phone:**
   - Sign up with an email, sign out, and sign back in. Try "Forgot your password?".
   - Open a product, check the stars and reviews section, and tap **Add to bag**. The bar should sit above the bottom tabs in the home-screen app.
   - Switch off Wi-Fi and open a page. You should see the "You're offline" panel with **Try again**.
5. **Try the admin (as an admin):**
   - Home page: hide a section and check the shop updates.
   - Brands & categories: upload a brand logo.
   - Reports: Last 30 days, then **Orders CSV**.
   - Reorder: check the suggested amounts look right.
   - Activity: your changes from above are listed.
   - Reviews: publish one review.
   - Products: tick two products, **Sale, move, labels** → 10% sale, then **End sale**.
   - The bell in the admin header turns the new-order sound on or off. Menu badges show orders, returns, questions and reviews waiting.
6. **Later, when you're ready to pay:** turn on Firebase's Blaze plan for SMS codes, then remove `VITE_AUTH_PHONE` and redeploy.

## Uptime monitoring (UptimeRobot, free)

UptimeRobot checks the shop every 5 minutes and alerts you when it's down. The free plan is enough.

1. Sign up at uptimerobot.com (free plan).
2. **Monitor 1, the shop:** New monitor → type **HTTP(s)** → name `Sport Heaven shop` → URL `https://sport-castle.vercel.app` → interval **5 minutes** → Create.
3. **Monitor 2, the API and database:** New monitor → type **Keyword** → name `Sport Heaven API` → URL `https://<your Render API address>/ready` → keyword `ready` → alert when the keyword is **not found** → 5 minutes → Create.
   - Find your API address in Render → **sport-castle-api** → the URL at the top of the page.
   - `/ready` answers `{"status":"ready"}` only when the server can reach the database, so this one check covers both.
4. **Alerts:** My Settings → Alert contacts → add your email. Install the UptimeRobot phone app for push alerts. Add Telegram as a contact too, if your plan offers it.
5. **Optional status page:** Status pages → New → add both monitors. You can share the link with staff.

### Check the live tracking page after a merge

On a push to main the end-to-end job opens the live tracking page at mobile width,
waits for the English or Khmer form and reads checkout policy through Vercel's API
rewrite. It never submits an order number. A failed attempt is retried twice.
The job checks availability and routing. Confirm the actual deployment commit in
Vercel if a release is delayed. Enable GitHub Actions failure notifications.

To repeat with Playwright Chromium installed, run
`node scripts/check-storefront.mjs --production`. Omit the flag for a local preview
on port 4173 with its API proxy running. Keep five-minute UptimeRobot checks for
the shop, API readiness and signup configuration as described in the backend
deployment guide.
