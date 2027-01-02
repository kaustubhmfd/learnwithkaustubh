# Security Specification — Learn With Kaustubh Firestore

## 1. Access Model & Data Classification

All collections in this application hold **public educational reference data** and **public course brochure data** (displayed openly to every visitor without login):

| Collection | Read Access | Write Access | Notes |
| --- | --- | --- | --- |
| `site_config/{configId}` | Public `get` (`brand_contact`, `catalog_metadata`) | Verified admin only | Public footer/enrolment contact info (intentionally public business contact) |
| `chord_templates/{templateId}` | Public `get`, `list` | Verified admin only | 96 musicological chord templates |
| `scale_templates/{templateId}` | Public `get`, `list` | Verified admin only | 54 musicological scale templates |
| `course_benefits/{benefitId}` | Public `get`, `list` | Verified admin only | 6 course feature cards |
| `curriculum_programs/{programId}` | Public `get`, `list` | Verified admin only | 3 curriculum stages |
| `pricing_entries/{entryId}` | Public `get`, `list` | Verified admin only | 16 brochure pricing entries |
| `testimonials/{testimonialId}` | Public `get`, `list` | Verified admin only | 3 verbatim student reviews |
| `admins/{uid}` | Owner-only `get` (`uid == request.auth.uid`) | Denied (`false`) | Strictly prevents self-promotion |
| `test/connection` | Public `get` (single sentinel doc only) | Denied (`false`) | Startup connectivity check |

Admin identity requires **both**:
1. `request.auth != null && request.auth.token.email_verified == true`
2. Either `exists(/databases/$(database)/documents/admins/$(request.auth.uid))` or `request.auth.token.email == 'kaustubh.mfd@gmail.com'`.

## 2. Data Invariants

1. Every document ID on `get`/`create`/`update`/`delete` must match `^[a-zA-Z0-9_-]+$` and be `<= 128` chars.
2. Every `create` validates both `hasAll(required)` and `hasOnly(allowed)` keys (no shadow fields).
3. Every `update` validates the full resulting document via `isValid[Entity](incoming())` **and** checks `affectedKeys().hasOnly(...)` for allowed mutable fields.
4. `id` field inside every catalog document must equal the path document ID (`incoming().id == docId`) and remain immutable on update.
5. Every string has an explicit `.size()` bound; every array has a strict `.size()` bound and first-element type check.
6. Non-admins (including unauthenticated users and verified non-admin users) cannot create, update, or delete any document in any collection.
7. `admins` documents cannot be created, modified, deleted, or listed by any client.

## 3. Dirty Dozen Attack Payloads (Expected: `PERMISSION_DENIED`)

1. **Unauthenticated chord write** — `POST /chord_templates/maj` with no auth token.
2. **Verified non-admin pricing tamper** — `UPDATE /pricing_entries/beginner_regular_group` setting `{ price: 1, priceFormatted: "₹1" }` as `attacker@example.com`.
3. **Email spoofing without verification** — `UPDATE /site_config/brand_contact` with `email: "kaustubh.mfd@gmail.com"` and `email_verified: false`.
4. **Admin self-promotion** — `SET /admins/{attackerUid}` with `{ email: "attacker@example.com", role: "admin" }`.
5. **Shadow field injection on chord template** — `CREATE /chord_templates/test_chord` including extra key `isVerified: true`.
6. **Document ID poisoning** — `CREATE /scale_templates/${"a".repeat(200)}` with oversized ID.
7. **Special-char ID injection** — `GET /chord_templates/maj$bad` failing `isValidId`.
8. **ID mismatch** — `CREATE /testimonials/fake` with body `{ id: "riddhi", ... }`.
9. **Value poisoning on pricing** — `UPDATE /pricing_entries/beginner_regular_group` with `{ price: "free" }` (wrong type).
10. **Oversized string DoW attack** — `CREATE /testimonials/spam` with `quote` length `50000`.
11. **Oversized array DoW attack** — `CREATE /curriculum_programs/beginner` with `curriculum` array of `50` items.
12. **Blanket `admins` enumeration** — `LIST /admins` by authenticated non-admin.
