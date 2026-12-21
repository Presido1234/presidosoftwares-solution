# PresidoSoftwaresSolution website

Static multi-page website with an online account system, owner-only admin panel, quote basket, quote-form storage and Vercel Web Analytics.

Business motto: **We serve you better.**

## Pages

- `index.html` — Home
- `services.html`, `website-development.html`, `app-development.html`, `software-installation.html` — Services
- `portfolio.html` — Portfolio
- `about.html` — About
- `contact.html` — Contact / quick quote
- `cart.html` — Quote basket / combined quote request
- `account.html` — Visitor accounts and owner sign-in
- `admin.html` — Owner-only admin panel
- `privacy.html` — Privacy policy

`account.html`, `cart.html` and `admin.html` are marked `noindex`; they are useful to visitors but not meant for search results.

## Local development

```bash
npm install
vercel dev
```

Open the URL printed by Vercel CLI. The public pages work without environment variables, but the admin panel, online basket storage, email delivery and analytics need the variables below.

## Environment variables

Set these in the Vercel project (Project Settings → Environment Variables):

| Variable | Required for | Purpose |
| --- | --- | --- |
| `BLOB_READ_WRITE_TOKEN` | Accounts, admin, content, leads, online basket | Vercel Blob read/write token. Create a private Blob store and connect it to the project. |
| `SESSION_SECRET` | Accounts/admin | Long random string used to sign session cookies. |
| `RESEND_API_KEY` | Email verification and confirmations | Resend API key. |
| `SITE_FROM_EMAIL` | Sending email | Verified sender address in Resend. |
| `BUSINESS_EMAIL` | Quote notifications | Address that receives new quote requests. |
| `GOOGLE_SHEETS_WEBHOOK_URL` | Optional lead backup | Apps Script webhook that receives quote JSON. |
| `VERCEL_ACCESS_TOKEN` or `VERCEL_TOKEN` | Visitor stats | Vercel access token allowed to read Web Analytics. |
| `VERCEL_PROJECT_ID` | Visitor stats | Target Vercel project ID. |
| `VERCEL_TEAM_ID` or `VERCEL_TEAM_SLUG` | Visitor stats | Needed only for team projects. |

Enable **Web Analytics** on the target Vercel project; otherwise `/api/stats` reports that stats are not configured.

## Admin access rules

- Everyone may view the website and create an account.
- Visitor accounts never receive admin rights.
- Admin rights are granted only server-side when the signed-in account is the **verified owner** of `olobadeidowu001@gmail.com`.
- Verification happens only through the code sent to that email.
- Entering the email during signup alone does **not** grant admin access.

The owner can edit public text, upload a logo and pictures, manage quote-basket items, read quote requests, view registered users and see Vercel visitor stats from `admin.html`.

## Quote basket

The basket is a **quote basket**, not a payment cart. Visitors add services, then submit one combined quote request. No payment is collected.

Basket items are stored online in Vercel Blob under an anonymous basket ID kept in the browser. A local copy is kept as a fallback if online storage is unavailable. Adding an item shows a thank-you prompt with a direct link to complete the quote.

## Pictures

The portfolio, team and about-page photo areas are picture slots. Each slot has a default image in `assets/` (`pic-web.svg`, `pic-web-2.svg`, `pic-app.svg`, `pic-app-2.svg`, `pic-install.svg`, `pic-install-2.svg`, `pic-team.svg`, `pic-story.svg`), so the pages look finished before any real photo is added.

The owner can replace any slot in the admin panel's **Pictures** tab. Uploads go to public Vercel Blob storage through `/api/images`; resetting a slot restores its default. Public pages read the current images from the same endpoint and fall back to the built-in defaults if storage is unavailable.

## Email behaviour

The quote endpoint (`api/quote.js`) saves every request to private Blob storage, notifies `BUSINESS_EMAIL`, sends the visitor the confirmation:

> We received your request and will reply within one business day.

If neither Blob storage nor email is configured, the browser opens the visitor's email app with the request pre-filled so no lead is lost.

## Placeholders to replace

These still need real business information:

- Business email: `info@presidosoftwaressolution.com`
- Working hours and precise street address in Abeokuta, Ogun State (city is confirmed; street is still a placeholder)
- Social profile URLs (`facebook.com/yourpage`, etc.)
- Testimonials and client names
- Portfolio projects, images and results
- About story and team details/photos
- Prices, timelines and package names
- Domain / hosting URLs in `og:url`, `sitemap.xml` and `robots.txt`
- Google Analytics ID in `analytics.js`
- Google Search Console verification tag in the page `<head>` sections

Placeholder content is intentionally left visible so it is not mistaken for confirmed business facts.

## SEO files

- `assets/og-image.svg` — social preview image
- `sitemap.xml` — public page list
- `robots.txt` — crawl rules and sitemap reference

Update the placeholder domain in all three files after the real domain is confirmed.
