# River Wild direct quote email (staging only)

The existing public quote form remains unchanged until the Cloudflare Worker has been configured and tested.

## Cloudflare free-plan configuration
1. Confirm the account that owns rwp-llc.org. Leave existing MX records and email forwarding untouched. Add contact@rwp-llc.org as a verified Email Service destination; the mailbox owner must complete its verification link.
2. Use a Cloudflare-provided workers.dev sending address where supported. Otherwise review the Email Sending onboarding changes for an isolated sending subdomain before making any DNS changes. No paid plan or changes to inbound mail are needed.
3. Create a managed Turnstile widget restricted to rwp-llc.org. Save its public site key as TURNSTILE_SITE_KEY and its secret as a Worker encrypted secret TURNSTILE_SECRET. Never commit secret values.
4. Deploy worker.mjs as a module Worker named river-wild-quote (no public catch-all route). Configure variables QUOTE_FROM, TURNSTILE_SITE_KEY, secret TURNSTILE_SECRET; the EMAIL send_email binding must restrict destination_address to contact@rwp-llc.org and allowed_sender_addresses to the chosen sender; the QUOTE_RATE rate-limiting binding should be 5 attempts per 60 seconds (unique namespace within this account). Do not enable logs containing form details.
5. Add narrow Worker route https://rwp-llc.org/api/quote* only. GET returns public widget key after required bindings exist. POST requires origin, valid JSON with bounded size, rate limit, clean fields and verified Turnstile token for the hostname and action. It sends only to the fixed company address, never to the submitted address, which is reply-to only.
6. Validate GET, rejected unauthenticated POST, a single marked synthetic form submission, and actual receipt in the business mailbox. Do not enable public frontend until the backend sends successfully. Test visible confirmation and failure states; verify existing property care and service detail pages.
7. Publish staged frontend changes to the production branch only after setup and testing. Rollback: revert the three frontend files to original production version, then disable the narrow Worker route if necessary. Do not change other Cloudflare routes or services.

Official references:
https://developers.cloudflare.com/email-service/get-started/send-emails/
https://developers.cloudflare.com/email-service/configuration/send-bindings/
https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/
https://developers.cloudflare.com/workers/configuration/routing/routes/

Test: node quote-worker/test.mjs (uses local synthetic requests and mock email/CAPTCHA only).

## Deployment checkpoint — 2026-12-28
- Created isolated `river-wild-quote` Worker in Business Sites account; active code version `8ff6e48a` before disabling workers.dev. The Turnstile widget is named `River Wild quote form`, restricted to `rwp-llc.org`, managed mode, pre-clearance off. Production secret encrypted; preview variables unset.
- Cloudflare Free only sends to verified destination addresses. The only added destination is `contact@rwp-llc.org`, pending owner confirmation. `QUOTE_FROM=quotes@riverwildpropertiesllc.workers.dev` (no root MX or DMARC changes); QUOTE_RATE namespace `26012281`, 5 attempts/60 seconds. Dashboard Email Service binding exposes only variable name, not sender/recipient restrictions; fixed recipient in reviewed code and free-plan verified-recipient restriction are enforced. For future Wrangler deployment, example config specifies tighter binding restrictions; do not expand recipients.
- Narrow fail-closed HTTPS quote route exists; workers.dev production and previews disabled. GET 200, missing Origin POST 403, malformed POST with correct Origin 400, PUT 405; homepage 200 with 13 service checkboxes, Notes health 200. Public frontend remains mailto until verification and receipt testing. `direct-quote-email-release` based on main commit `67033e2cab040fa067f05bca73f94a08f0004292`, tip `6e29a823619b394e40df0bb60b74d9f2f171695f`, changes only index.html, script.js, styles.css. No inbox receipt tested yet. No secrets in this repository.
## Successful end-to-end test — 4:23 PM Central, Dec 28
Owner verified contact@rwp-llc.org. Approved test from the real domain, using normal Turnstile managed verification, same-origin JSON POST, real email binding, fixed recipient, reply-to test@example.com, and property monitoring + lawn mowing, returned HTTP 200 {ok:true}. Brandon confirmed the email arrived. The temporary same-origin diagnostic page was removed; it returns HTTP 404, production GET remains 200. Restored tested production handler version `9c1b867e`. Discovered and fixed a Turnstile async-script ready() incompatibility (render directly after onload); frontend mock confirmed service selection, care dropdown, successful submit/reset, failed submit preserving values. Release branch tip `b8e9070fb34f12718f24151e414c6204f335dcd8`; main unchanged pending publication approval.

## Production publication — 4:25 PM Central, Dec 28
Brandon expressly approved publishing. `main` fast-forwarded to tested release `b8e9070fb34f12718f24151e414c6204f335dcd8`. Public homepage returned 200 with direct form, 13 checkboxes, and `v=20261228-direct` assets; JS, CSS, quote API, and ORION Notes health all returned 200. Real browser selected lawn mowing plus the weekly care dropdown; both monitoring and lawn mowing remained selected and form frequency became Weekly. Real Turnstile completed and submit became enabled. No second test email sent; actual delivery already verified and confirmed by Brandon. Temporary diagnostic path returns 404. Rollback the three frontend files via a new revert commit to restore draft flow if needed; retain API unless separately disabling it.
