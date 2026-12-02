# Auth overhaul — plan

Spec: user request of 2026-12-02 (no separate spec doc). Rulings are provisional against that request.

Goal: sign-in / register / reset / sign-out work for real (Firebase), with clear errors,
confirm-password, resend (verification email, reset email, SMS code), Cloudflare Turnstile
bot check, and a guest account menu on the profile icon (like the reference screenshot).

## Tasks
1. Error messages per flow: email flow never shows the SMS error. Add emailOff, disabled, etc.
2. Register: confirm-password field + mismatch error; password rule hint.
3. Verify-email step after register, with "Resend email" (60 s cooldown); adapter.resendVerification().
4. Reset: after sending, "Resend link" (60 s cooldown).
5. Phone: "Resend code" (60 s cooldown) on the code step.
6. Cloudflare Turnstile: <Turnstile> widget (VITE_TURNSTILE_SITE_KEY); forms need a token;
   token checked by the API (POST /v1/auth/human) before Firebase is called.
   Backend (sport-backend): route + TURNSTILE_SECRET_KEY, verifies with Cloudflare siteverify.
7. Account menu on the profile icon: guests get Welcome / Sign in / Register + Membership,
   Orders, Track order, Help; members get name, Account, Orders, Points, Sign out.
   /sign-in?mode=register opens the register form.
8. i18n (en + km) for every new string. Tests for each task. typecheck + lint + vitest green.

Test command: npx vitest run && npx tsc --noEmit
