# Sport Uniforms 360 data layer

`seed.json` is the canonical store document. It is extracted from the live
Version A storefront generator by `../../build/extract_seed.py`, so it carries
the real current content: 213 products, 10 categories, 8 hero slides,
19 home sections, 6 sport tiles, 6 sample reviews, 3 guides, 5 FAQs and a
248-item media index. A bundled copy lives at `../../backend/seed.json` for
the production installer; re-running the extractor refreshes both and
preserves the admin user entry.

Only the brand, tagline, six sports, blue/black/white and the WhatsApp number
+1 (406) 743-8678 are client facts. Catalogue entries, reviews and guides are
sample content and carry `sample: true`. `settings.priceDisplay` is `false`
(Option 1 clean cards); prices are `null` until real prices exist.

## Schema (schemaVersion 1)

- `meta` - version, brand, provenance, facts note
- `settings` - brandName, tagline, whatsappDisplay / whatsappNumber /
  whatsappLink (one WhatsApp field in admin since v25: the display
  number is the source of truth, digits and link are derived from
  it), email, socials {facebook, instagram, tiktok, youtube},
  logo, logoWhite, announcement {enabled, text, subtext, link},
  seo {title, description}, priceDisplay, currency, priceNote
- `heroSlides[]` - id, eyebrow, heading, subtext, ctaLabel, ctaHref,
  secondaryLabel, secondaryHref, image, sort, visible
- `homeSections[]` - id, type (collection | sportTiles | trust | why |
  featured | promo | reviews | newsletter | blog | need), kicker, heading,
  categorySlug, start, cardsShown, ground, body, ctaLabel, ctaHref, image,
  sort, visible
- `categories[]` - id, slug, title, cardTitle, garments, description, image,
  sport, sort, visible, sample
- `products[]` - id, slug, file, title, categorySlug, sport, sizes[],
  colours[] {name, hex}, shortDescription, description, specs[], images[],
  featured, sort, status (published | draft), price, comparePrice, sample
- `sportTiles[]` - id, slug, name, garments, garmentsLine, image, href,
  sort, visible
- `reviews[]` - id, title, text, name, rating, sample, visible, sort
- `blog[]` - id, slug, title, excerpt, body, image, href, author, dateLabel,
  status, visible, sort, sample
- `faq[]` - id, question, answer, visible, sort
- `pages` - about, ordering {steps[]}, sizeGuide {columns, rows[]}, contact,
  sports, catalogue, collections, uniforms, footer
- `media[]` - id, path, name, alt, source (seed | upload)
- `quotes[]`, `newsletterSubscribers[]` - inbox data, empty in the seed
- `users[]` - admin accounts. Preview only: salted SHA-256 hash for the
  preview login check. Production passwords are hashed server-side with
  `password_hash()` and never come from this file.
- `activityLog[]` - admin actions, empty in the seed

Image paths are relative to the `flow-d6/` root (for example
`img/home-v3/hero-1.jpg`). Uploaded preview images use `idb:<id>` references
resolved from IndexedDB on the same origin; production uploads use
`uploads/<file>` paths from the PHP backend.

The public storefront document is this schema minus `users`, `activityLog`,
`quotes` and `newsletterSubscribers`, and with draft products removed in
production. See `../admin/README.md` for the override key the admin writes.
