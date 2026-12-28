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
