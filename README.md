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

## Known limitations
- Photo files are served at unguessable URLs without auth. Add signed URLs before storing anything sensitive.
- A photo uploaded for generation but never saved into a recipe stays on disk (no cleanup job yet).
- Dev traffic is plain HTTP. Use HTTPS in production.
