# Recipe Book

Take or upload a photo of a dish, get an AI-written recipe, and keep it in your own recipe book.
Phase 1 (personal recipe book) is built. Sharing, feed and comments are Phase 2/3.

- `backend/`: Fastify + Prisma (SQLite for dev) + Claude vision. Holds the API key.
- `mobile/`: Expo (React Native) app for iOS and Android.

## Requirements
- Node 22.13 or newer (Expo SDK 58 requires it; the backend also runs on Node 20).
- An Anthropic API key.

## Run the backend
```sh
cd backend
cp .env.example .env     # then set JWT_SECRET (long random string) and ANTHROPIC_API_KEY
npm install
npx prisma migrate dev
npm run dev              # http://localhost:3000
npm test
```

## Run the app
```sh
cd mobile
npm install
# Real phone: point the app at your computer's LAN IP
echo 'EXPO_PUBLIC_API_URL=http://192.168.x.x:3000' > .env
npx expo start           # press i (iOS simulator), a (Android emulator), or scan the QR in Expo Go
```
The Android emulator reaches the host at `http://10.0.2.2:3000` (the default on Android).

## Features (Phase 1)
- Photo (camera, library, or web image URL) to recipe: title, ingredients, steps, time, servings, confidence and caveats.
- Recipe book: save, search, favorites, edit, personal notes, delete.
- Optimize with a goal (healthier, vegetarian, faster, scale servings, custom...). Shows a diff; nothing is saved until you apply it. Revert to the original AI version at any time.
- Photos: several per recipe, from camera, library, or a web URL. Cover photo selection.

## Design decisions for Phase 2 (sharing)
- Every photo has `source`: `upload` (from the device) or `url` (from the web). Only `upload` photos may be published. `Recipe.visibility` already exists and defaults to `private`.
- Web image downloads block private and internal addresses (SSRF), re-check redirects, and cap size and type.
- Dev DB is SQLite. For production switch the Prisma provider to `postgresql` and move photos to S3-compatible storage behind a CDN.

## Paid recipes: required App Store Connect setup

Sellers can price a public recipe at one of five fixed tiers (StoreKit has no API for
arbitrary per-item prices, so Apple requires a separate, individually-priced In-App
Purchase product per tier — not per recipe). Buyers purchase through Apple In-App
Purchase; the backend verifies the signed transaction against Apple directly
(`backend/src/iap.ts`) before unlocking the recipe. **Purchases will fail until you
complete this setup**, regardless of whether the code works:

1. In App Store Connect, under your app → Monetization → In-App Purchases, create
   **5 Consumable** products with exactly these product IDs (must match
   `PRICE_TIERS` in `backend/src/schemas.ts` and `IOS_BUNDLE_ID`/`com.mamlee.isear`):
   - `com.mamlee.isear.recipe.tier_099` — $0.99
   - `com.mamlee.isear.recipe.tier_199` — $1.99
   - `com.mamlee.isear.recipe.tier_299` — $2.99
   - `com.mamlee.isear.recipe.tier_499` — $4.99
   - `com.mamlee.isear.recipe.tier_999` — $9.99

   (Consumable, not non-consumable: a buyer can purchase different recipes at the
   same tier repeatedly. Each product needs a display name/description for review,
   and localized pricing is set automatically from the US price point you pick.)
2. Set `IOS_BUNDLE_ID` (defaults to `com.mamlee.isear`) and `APPLE_IAP_ENVIRONMENT`
   (`Sandbox` while testing, `Production` once the products are approved and live)
   on the backend. See `.env.example`.
3. Sign the **Paid Applications Agreement** in App Store Connect (Agreements, Tax,
   and Banking) — IAP purchases fail entirely without an active agreement, even in
   sandbox for some account states.
4. For local/TestFlight testing, create a **Sandbox Tester** Apple ID (Users and
   Access → Sandbox → Testers) and sign into it on the test device under
   Settings → App Store → Sandbox Account, not your real Apple ID.
5. Rebuild the mobile app (`expo-iap` is a native module; it is not present in any
   build made before it was added) and submit/distribute as usual.

None of this is automatable from code or CLI — it requires your Apple Developer
account login in the App Store Connect web dashboard.

### What's built vs. not yet (Phase A vs. later)
- Done: seller sets a price tier, buyer purchases via Apple IAP, server verifies the
  transaction and unlocks the recipe's ingredients/steps, "Paid" tab lists what you've
  bought, Explore/Following feeds show price badges for paid recipes.
- Not done yet (explicitly deferred): **paying sellers**. Apple pays the app's own
  account, not the recipe's creator. `Purchase.sellerOwedCents` / `payoutStatus` form
  a ledger of what's owed, but no payout mechanism (e.g. Stripe Connect transfers)
  exists yet. Treat seller earnings as "owed, not yet paid" until that phase ships.

## Known limitations
- Photo files are served at unguessable URLs without auth. Add signed URLs before storing anything sensitive.
- A photo uploaded for generation but never saved into a recipe stays on disk (no cleanup job yet).
- Dev traffic is plain HTTP. Use HTTPS in production.
