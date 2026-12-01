# Salon sharing and deep links

Salon shares use `https://hairxsalon.com/salon/SAL-000001`, where `SAL-000001` is the existing salon `publicId`. Internal Mongo IDs are still accepted by the pre-existing browse API for backward compatibility, but are never emitted in new shares.

## What is deployed

- `GET /salon/:publicId` is a public server-rendered landing page. It returns the initial Open Graph and Twitter Card tags, so WhatsApp, Telegram, SMS clients, and email clients can scrape the image, name, address, rating, and canonical URL without executing JavaScript.
- It exposes only active salon details, active branch addresses, public service names/prices, and aggregate ratings. Deleted/inactive or malformed IDs return `404`.
- `GET /.well-known/assetlinks.json` returns Android Digital Asset Links from environment configuration.
- `GET /.well-known/apple-app-site-association` returns the Apple Universal Links association from environment configuration.
- `GET /share-assets/salon-fallback.png` is the public HTTPS fallback preview image.

The page response has a five-minute browser cache, ten-minute shared-cache lifetime, short stale-while-revalidate window, CSP, output escaping, and a separate public-page rate limit.

## Required environment

Set these on the service that serves `hairxsalon.com`:

```dotenv
PUBLIC_SHARE_BASE_URL=https://hairxsalon.com
PLAY_STORE_URL=https://play.google.com/store/apps/details?id=com.hairxsalon.app
APP_STORE_URL=https://apps.apple.com/app/idYOUR_APP_ID
ANDROID_APP_PACKAGE=com.hairxsalon.app
ANDROID_APP_LINKS_SHA256_CERT_FINGERPRINTS=AA:BB:...:FF
IOS_APP_ID_PREFIX=YOUR10CHARTEAMID
IOS_BUNDLE_IDENTIFIER=com.hairxsalon.app
```

Do not use the placeholder store links or fingerprint above. `ANDROID_APP_LINKS_SHA256_CERT_FINGERPRINTS` must be the SHA-256 signing certificate fingerprint shown by Google Play App Signing (and, if applicable, the EAS/upload certificate), separated with commas. `IOS_APP_ID_PREFIX` is the Apple Developer Team ID/App ID prefix. Until those values are configured, the well-known endpoints deliberately return `503` rather than publish false verification data.

`EXPO_PUBLIC_SHARE_BASE_URL=https://hairxsalon.com` is embedded in preview and production EAS builds. It must remain identical to the domain in `apps/customer-app/app.json`.

## Domain and deployment

1. Point `hairxsalon.com` to the public web/API ingress and terminate TLS there.
2. Proxy these exact paths to the `salon-api` service without HTML rewriting or redirects:
   - `/salon/*`
   - `/.well-known/assetlinks.json`
   - `/.well-known/apple-app-site-association`
   - `/share-assets/*`
3. Preserve the original `Host` and `X-Forwarded-Proto` headers. The public image and the page itself must be reachable anonymously over HTTPS.
4. Configure `PUBLIC_SHARE_BASE_URL` at that deployment, then verify a `curl -I https://hairxsalon.com/salon/SAL-000001` response is `200` and includes `Cache-Control`.
5. Before first production share, ensure every existing salon has a `publicId`. New salons receive one through the existing `publicIdPlugin`; run `node src/scripts/backfillPublicIds.js` from `salon-api` once for legacy records before enabling sharing.

## Android App Links

The Expo configuration declares `https://hairxsalon.com/salon/*` with `android:autoVerify=true` for package `com.hairxsalon.app`.

1. Fill the Android signing fingerprint environment variable and deploy.
2. Open `https://hairxsalon.com/.well-known/assetlinks.json` in a browser and confirm the package and fingerprint exactly match Google Play.
3. Build a new production/release app (`eas build --platform android --profile production`) and install it from the signed channel to test; Expo Go does not verify App Links.
4. Test `adb shell am start -W -a android.intent.action.VIEW -d https://hairxsalon.com/salon/SAL-000001 com.hairxsalon.app` and test the same link from WhatsApp/SMS with the app closed and open.

## iOS Universal Links

The Expo configuration declares `applinks:hairxsalon.com` for bundle ID `com.hairxsalon.app`.

1. Set the Apple App ID prefix and deploy the AASA endpoint with no authentication or redirect.
2. Enable Associated Domains for this App ID in the Apple Developer portal.
3. Build and install a signed iOS build (`eas build --platform ios --profile production`) on a device; simulator/Expo Go behavior is not sufficient evidence.
4. Long-press then open a salon link from Messages, and test both a terminated and running app.

## Release test checklist

- [ ] A salon with image, rating, and services has distinct WhatsApp/Telegram preview metadata.
- [ ] A salon without an image uses `/share-assets/salon-fallback.png`.
- [ ] A salon without ratings still shares and renders safely.
- [ ] Share sheet works through WhatsApp, Telegram, SMS, email, and Copy Link.
- [ ] The HTTPS link opens the exact salon in a signed Android/iOS build when verified.
- [ ] Without the app, the link renders the public page and visible store CTA(s).
- [ ] Invalid, malformed, inactive, and deleted salon links return `404` and do not leak data.
- [ ] Links work for a cold launch and while the app is already running.
- [ ] Validate the live page with a WhatsApp share and a crawler/OG debugger after DNS/TLS deployment.
