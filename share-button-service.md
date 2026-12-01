# Feature Implementation: Dynamic Salon Sharing with Rich Previews and Deep Linking

## Objective

Implement a complete, production-ready Salon Sharing functionality in the existing Salon SaaS mobile application.

The purpose is to allow users to share salon details through WhatsApp, Telegram, SMS, email, and other supported applications.

When a recipient receives the shared salon link and clicks it:

- If the mobile application is installed, it should open the application directly.
- It should navigate to the exact salon details screen corresponding to the shared salon.
- If the application is not installed, it should open a public web fallback page displaying the salon details and an option to install the application.

The shared content should include:
1. Salon cover image or primary salon image.
2. Salon name.
3. Salon address/location.
4. Salon rating.
5. A clickable dynamic salon URL.

---

## Phase 1: Analyze the Existing Project

Before writing any code, inspect the entire existing project structure.

Identify:

- Mobile application framework and Expo configuration.
- Existing navigation architecture (React Navigation / Expo Router).
- Backend architecture and API structure.
- Database schema and salon model.
- Existing salon details screen.
- Existing image storage system (Cloudflare R2, S3, or another provider).
- Existing salon ID or public ID generation mechanism.
- Existing authentication and authorization middleware.
- Existing domain, hosting and deployment configuration.

Important:
- Reuse the existing architecture and coding conventions.
- Do not introduce unnecessary dependencies.
- Do not duplicate existing APIs or services.
- Do not modify unrelated features.
- Do not replace existing navigation.
- Do not assume database field names. Inspect the actual schema.

First provide a short implementation plan identifying the files that need modification or creation. Then implement the feature.

---

## Phase 2: Mobile Application – Share Functionality

Implement a reusable salon-sharing service.

Suggested service:

`services/salonShareService.js`

The service should:

1. Accept the salon object or salon ID.
2. Generate a unique share URL using the salon's existing public identifier.
3. Prepare the salon's name, address and rating.
4. Invoke the native sharing interface using React Native's Share API or an appropriate Expo-compatible implementation.
5. Handle errors and cancellation gracefully.

Example URL:

`https://yourdomain.com/salon/12345`

Example shared message:

Check out The Royal Salon!

📍 Patia, Bhubaneswar, Odisha
⭐ 4.8/5 Rating

Explore services and book your appointment:

https://yourdomain.com/salon/12345

Integrate this service into the existing salon details screen.

### UI Requirements

- Add a Share icon/button to the salon details screen.
- Follow the application's existing design system.
- Maintain existing spacing, typography, colors and responsiveness.
- Display a loading state if necessary.
- Prevent repeated share actions while processing.
- Provide appropriate error handling.

Do not create a separate salon details screen if one already exists.

---

## Phase 3: Dynamic WhatsApp Rich Link Preview

This is a critical requirement.

When the salon URL is shared through WhatsApp, the link should automatically generate a rich preview containing:

- Salon image.
- Salon name.
- Salon address.
- Salon rating.
- Website/domain information.

Implement server-rendered HTML metadata for each salon.

Example:

`https://yourdomain.com/salon/12345`

The backend should retrieve the corresponding salon information from the database and return HTML containing dynamic Open Graph metadata.

Required metadata:

- og:title = Salon name
- og:description = Salon address and rating
- og:image = Publicly accessible salon image URL
- og:url = Canonical salon sharing URL
- og:type = website

Also include appropriate Twitter Card metadata.

Example:

```html
<meta property="og:title" content="The Royal Salon" />

<meta property="og:description"
content="Patia, Bhubaneswar | Rating 4.8/5" />

<meta property="og:image"
content="https://cdn.yourdomain.com/salon-image.jpg" />

<meta property="og:url"
content="https://yourdomain.com/salon/12345" />

<meta property="og:type" content="website" />

<meta name="twitter:card" content="summary_large_image" />
```

### Important Technical Requirements

- Metadata must be generated dynamically for each salon.
- Do not depend on client-side React rendering for Open Graph metadata.
- WhatsApp crawlers must receive metadata directly in the initial HTML response.
- Salon images must be publicly accessible over HTTPS.
- Use the salon's primary image or cover image.
- Provide a fallback image if the salon does not have an image.
- Validate salon IDs and handle invalid or deleted salons.
- Return appropriate HTTP status codes.
- Avoid exposing private salon information.
- Implement appropriate caching without serving stale metadata indefinitely.

Do not assume the example domain or database fields are actual project values. Use the existing project configuration.

---

## Phase 4: Deep Linking and App Linking

Implement proper deep linking so clicking a shared salon URL opens the correct screen in the mobile application.

Use:

- Android App Links.
- iOS Universal Links.
- Expo Linking or the existing navigation linking configuration.

Example:

`https://yourdomain.com/salon/12345`

### Expected Behaviour

When a recipient clicks the shared URL:

**Scenario A: Application installed**

1. Operating system recognizes the verified domain.
2. Opens the mobile application.
3. Application extracts the salon identifier from the URL.
4. Fetches the latest salon details from the backend.
5. Navigates directly to the existing Salon Details screen.
6. Displays the correct salon information.

**Scenario B: Application not installed**

1. Open the public salon webpage.
2. Display the salon image, name, address and rating.
3. Display available salon information where appropriate.
4. Provide a button to download/install the mobile application.
5. Keep the public salon webpage functional without requiring authentication for publicly available information.

### Android Configuration

Configure:

- Android intent filters.
- HTTPS App Links.
- `android:autoVerify="true"`.
- Digital Asset Links file (`/.well-known/assetlinks.json`).

Use the actual Android application package name and production signing certificate SHA-256 fingerprint.

### iOS Configuration

Configure:

- Associated Domains entitlement.
- `applinks:yourdomain.com`.
- Apple App Site Association file (`/.well-known/apple-app-site-association`).
- Expo configuration and existing linking setup.

Use the actual iOS bundle identifier and application identifier prefix.

Do not invent signing fingerprints or application identifiers.

---

## Phase 5: Navigation and Data Fetching

Integrate incoming shared links with the existing navigation architecture.

Requirements:

- Support application launches from terminated state.
- Support links received while the application is already running.
- Handle incoming links through the existing navigation system.
- Extract the correct salon ID.
- Fetch fresh salon information from the backend.
- Display a loading state during data retrieval.
- Handle invalid IDs, deleted salons and network errors.
- Prevent duplicate navigation events.
- Ensure authentication is not unnecessarily required for public salon details.

Do not create duplicate navigation stacks or duplicate salon detail screens.

---

## Phase 6: Public Salon Landing Page

Create a lightweight, responsive public salon webpage for users who do not have the mobile application installed.

Display:

- Salon cover image.
- Salon name.
- Rating and review count, if available.
- Full salon address.
- Short salon description.
- Available services and prices, if publicly available.
- Download/Open App CTA.
- Appropriate branding.

The webpage should work on mobile browsers and desktop browsers.

The public page should also serve as the source of dynamic Open Graph metadata.

If an app installation is available through an app store, use the actual store URLs configured for the application.

---

## Phase 7: Security and Performance

Ensure:

- Public salon endpoints expose only approved public information.
- No sensitive customer or owner information is exposed.
- Validate all incoming salon identifiers.
- Sanitize metadata fields.
- Use HTTPS for all shared URLs and images.
- Implement appropriate rate limiting for public endpoints.
- Optimize image sizes and loading.
- Handle unavailable images gracefully.
- Do not expose internal database IDs if the application already uses public IDs.

---

## Phase 8: Testing Requirements

Test the complete workflow.

### Sharing Tests

- Share through WhatsApp.
- Share through Telegram.
- Share through SMS.
- Share through email.
- Copy salon link.
- Test salons with and without images.
- Test salons with and without ratings.

### Deep Linking Tests

- Open link when application is installed.
- Open link when application is not installed.
- Open link when application is terminated.
- Open link when application is already running.
- Test multiple salon IDs.
- Test invalid salon IDs.
- Test deleted salons.

### Preview Tests

- Verify salon image appears in WhatsApp preview.
- Verify salon name is correct.
- Verify address and rating are correct.
- Verify each salon generates its own preview.
- Verify fallback image handling.

Use actual Android and iOS devices where available. Expo Go alone is not sufficient for validating production App Links and Universal Links.

---

## Final Deliverables

After implementation, provide:

1. Summary of the implemented functionality.
2. List of newly created files.
3. List of modified files.
4. Backend API endpoints created or modified.
5. Mobile application changes.
6. Deep-link configuration changes.
7. Environment variables required.
8. Domain configuration instructions.
9. Android App Links verification instructions.
10. iOS Universal Links verification instructions.
11. Build and deployment instructions.
12. Complete testing checklist.

Clearly identify anything requiring manual configuration, such as domain verification, Apple Developer settings, signing certificates or Play Store deployment.

## Important Instructions

- Work within the existing project architecture.
- Do not rewrite working application modules.
- Do not introduce mock salon data into production code.
- Do not hardcode salon details.
- Do not use static URLs for individual salons.
- Use dynamic URLs generated from actual salon records.
- Maintain backward compatibility.
- Do not claim the feature is production-ready until the relevant configurations and tests have been completed.

The final objective is a fully functional, production-ready salon-sharing system that shares rich salon previews through WhatsApp and other applications and opens the exact salon details screen when the recipient clicks the link.