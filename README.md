# Ilama Preschool Mobile — Expo SDK 54

Role-based Expo app connected to the same Firebase Authentication and Realtime Database as the web admin.

## Setup

1. Copy `.env.example` to `.env` and use the same `NEXT_PUBLIC_FIREBASE_*` values from the web `.env.local`, changing the prefix to `EXPO_PUBLIC_`.
2. Publish the updated root `firebase.database.rules.json` in Firebase Console.
3. Set `EXPO_PUBLIC_WEB_API_URL` to the Next.js server URL reachable from the phone. For local Wi-Fi, use the computer LAN IP (for example `http://192.168.1.20:3000`), not `localhost`.
4. Add a driver and email in the web admin, then click **Access**. Firebase Auth, UID, driver role, and driver ID mapping are created automatically. On first mobile login, the driver enters that approved email and chooses a password.

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code using Expo Go 54. Parent accounts use the existing web-admin access/password flow.

## First-use app guide

The first signed-out launch shows a short welcome guide. Each parent or driver account also gets a role-specific tour on its first sign-in on that device. Guides include Next, Back, Skip, a step indicator, and Get started. Skip, Get started, and Android back mark that guide as seen using local AsyncStorage; no Firebase writes or extra permissions are needed. Clearing app data or reinstalling resets this local preference.

Use **Replay app guide** on the sign-in screen, **Parent > Profile**, or **Driver > Home** to restart the relevant tour from the beginning. The parent tour covers Home, Track, Pickup, Alerts, School, and student passes; the driver tour covers trips, maps, route saving, boarding, chat, and emergency alerts.

Check on a phone: launch with fresh app data, navigate forward/back, skip, reopen the app to confirm the guide stays dismissed, and replay it. Repeat after signing in as each role and check Android back and a small screen with larger text.

## Location behavior

### Free maps on Android and iOS

All mobile maps now use **OpenStreetMap tiles with a locally bundled Leaflet renderer inside react-native-webview**: Driver Map, Parent Track, both Full Views, pickup/nursery selection and emergency maps. No Google Maps API key, Google Cloud billing account or map-provider signup is needed for the default map. The previous Google Maps key build requirement has been removed.

Existing Firebase coordinates and subscriptions are reused. One-minute GPS saves, saved/live bus animation, waiting student name labels, pickup removal after boarding, route lines, nursery markers, map tap/drag selection and camera-follow controls are preserved. Names are permanent map labels and update when siblings board. Only map tiles are downloaded; Leaflet JS/CSS and the custom bus/pin icons run locally in the app. No student names or Firebase credentials are sent to the tile server.

The default map loads the visible area from `https://tile.openstreetmap.org/{z}/{x}/{y}.png` over HTTPS. It needs internet for uncached map tiles. The app identifies its tile requests, uses normal HTTP caching, displays visible OpenStreetMap attribution and does not prefetch or offer offline downloads. Tile failures show an in-map connection message with Retry; a WebView process failure shows Retry map while the rest of the app remains usable. Retrying restores current markers and the last requested camera.

OSM's community tile service is available for normal interactive use under its [tile usage policy](https://operations.osmfoundation.org/policies/tiles/); it has limited capacity and no uptime guarantee. For a large deployment, use a suitable OSM tile provider. Optional `EXPO_PUBLIC_MAP_TILE_URL` (HTTPS XYZ template) and `EXPO_PUBLIC_MAP_ATTRIBUTION` variables let a build select another provider. Attribution text is displayed as plain text; include the provider credit and OpenStreetMap contributors. An invalid or empty URL falls back to OSM.

Install the updated dependencies and rebuild existing development/preview/production apps to include the WebView native module:

```bash
cd mobile
npm install
npx expo start --clear
# Android APK:
npx eas-cli build --platform android --profile preview
```

Expo Go includes WebView, so it can run the new map after dependencies are installed. An existing APK must be replaced by the rebuilt APK. Firebase settings, GPS permissions, login, chat, trip timing and saved locations continue to use their existing configuration.

Leaflet is pinned to 1.9.4. Run `npm run maps:bundle` after intentionally updating it to regenerate `assets/maps/leaflet.json`; its BSD license is included alongside the bundle. The map does not depend on a JavaScript CDN.

Run `npm run test:map-browser` to smoke-test the real Leaflet page using an installed Chrome/Edge/Chromium browser (`MAP_CHECK_BROWSER` can select the executable). It checks visible labels, bus movement, sibling boarding, route clearing, draggable selection and map-click GPS events. The preview is saved to `.expo/osm-map-check.png`.

Check on physical Android/iOS devices: open each role's map and Full View, pan/zoom, resume Follow bus, save fresh live/manual/automatic GPS points, board siblings one at a time, stop/restart a trip, tap/drag/save/cancel pickup and nursery points, open an emergency map and retry without connectivity. The automated suite covers the bridge, GPS validation, screen behavior and unchanged Firebase saves. Native WebView gestures still need device verification.

### App icon

The launcher uses a custom teal location pin and yellow school bus, generated with the built-in image generation tool. Design prompt: a friendly geometric front-view preschool bus inside a teal map pin, navy windows, cream highlights and orange accents, no text, isolated on transparent background. `assets/images/ilama-icon.png` is the opaque 1024px app icon; `ilama-adaptive-foreground.png` and `ilama-adaptive-monochrome.png` provide Android adaptive/themed icons. The adaptive mark fits inside the central 640px of its 1024px canvas to allow launcher masks. The splash screen and favicon use the same mark.

Expo Go supports foreground location sharing while the driver screen is open. The configured EAS development/production build uses `expo-task-manager` background GPS and an Android foreground service. While a trip is active, Android shows a persistent notification and location continues while minimized/locked. Expo Go cannot run this background service.

```bash
npx eas-cli build --profile development --platform android
```

## Parent bus following

Parent **Track** and **Full View** focus on the assigned bus at a street zoom and follow its new GPS positions with a 1.2-second camera animation. The bus marker also moves smoothly between received positions using the same 1.2-second Leaflet animation on Android and iOS. Later fixes preserve the selected zoom instead of repeatedly fitting the entire route.

The bus marker uses the newest location from live GPS or a route point saved by the assigned driver, including the one-minute automatic saves and manual saves. Each new saved position uses the same marker and camera animation. Saved positions are labeled **Last saved position** with their save time; newer live GPS takes over automatically. Other drivers' saved points and admin route pins cannot move the bus marker.

Dragging the map pauses camera following while the marker continues updating. Tap **Follow bus** to recenter and resume, or **View route** for an overview of the trail, saved route points, pickup and nursery. With no bus position, the map shows the available route points until GPS arrives. Switching drivers clears the previous driver's tracking state; malformed coordinates and older GPS samples cannot move the marker backwards. The inline map pauses its camera while Full View is open.

On two phones, share driver GPS and open Parent Track. Verify the first focus, marker and camera movement across several GPS fixes, one-minute automatic saves, manual route saves, saved position fallback with no live GPS, pan/zoom, Follow bus, View route, Full View, switching children with different drivers, and stop/restart GPS. Map animation and WebView gestures need Android/iOS device verification.

## Student passes

The parent Profile tab displays a pass for every student linked to the signed-in account. Each QR code encodes the exact student ID as plain text, with the name, class, and student ID printed on the card. Tap a code to open a larger view for scanning. Codes are generated locally using `react-native-qrcode-svg`; no external QR service receives student data.

## Driver QR boarding

Drivers can open **Scan & board** from Home or **Scan student QR** in Children. The scanner reads the exact student ID printed on a parent pass. Only records with `accessStatus: "active"` and the signed-in driver ID qualify. Successful scans save `students/<Firebase record key>/status` as `boarded`; repeated scans show Already boarded. Parent Home and student passes update through their existing realtime subscription. Children includes All / Waiting / Boarded counts and filters, plus Mark waiting for the next trip.

Driver **Map** and **Full View** show waiting students' names above each orange pickup marker. Boarding a child removes their name immediately; a shared pickup stays until all eligible children there have boarded. Absent, inactive, and other drivers' children do not create pickup markers. **Mark waiting** restores the marker for the next trip without deleting or resaving the parent's pickup location. Pickup counts on Home and Map reflect the remaining stops. The parent UID in the pickup path links current children, including siblings added after the location was saved; legacy students without a parent UID can match the saved student IDs.

Pickup pins use Leaflet markers with permanent student-name tooltips. Labels render as text and remain visible without native marker snapshots or font loading. Tapping a marker opens the parent and waiting-child details. Check first map load, Full View, long names, siblings boarding one by one, and Mark waiting on Android/iOS.

Publish the updated root `firebase.database.rules.json` before using boarding: drivers need the new restricted status read/write rules. Existing development/production app binaries must be rebuilt to include Expo Camera and its camera permission; Expo Go includes the camera module. Test on a physical phone with camera access and internet connectivity.

## Automatic route points and daily absence

During an active trip, foreground and background GPS publishing saves a current route point after each 1-minute interval. The schedule persists across app restarts and is removed when the trip stops. Stop first marks the trip inactive, then removes the driver's completed automatic route points from all routes recorded during the trip, including older leftovers on those routes. Manual route points, other drivers' points, parent pickups, and nursery locations remain. Firebase subscriptions remove the deleted points from both Driver and Parent maps. Late auto-save writes are rejected for stopped trips; failed cleanup can be retried and must finish before the next trip starts. The assigned route is looked up at save time; points are idempotent per trip/time slot, and failed saves retry without stopping live tracking. The Route tab shows the last automatic save and retains Save a route point now. A save happens on the first fresh GPS update after the interval; background delivery may be delayed by the phone OS. Expo Go requires the app to remain open; background operation needs a development/production build.

Driver screens, Parent Home cards, Parent Track, and both Full View maps show a small **HH:MM:SS** trip timer. It uses the shared `tripStatus/<driver ID>/startedAt` and `stoppedAt` timestamps, updates each second while active, freezes when stopped, and resets for a new trip. Reopening the app or resuming after the screen was locked recalculates elapsed time from the saved timestamps. Check two signed-in phones for start, stop, restart, app resume, cleanup failure/retry, and switching children with different drivers.

Each child card on Parent Home has Absent today / Mark present. Absence expires at the next midnight in Asia/Colombo. Absent children are excluded from available driver counts, boarding, and pickup markers; a shared parent pickup remains if any linked child is available. QR codes cannot board absent children. Updated Firebase rules restrict attendance writes to the linked parent and check absence again when a driver saves boarding. Publish the updated root firebase.database.rules.json to enable these changes.

Run `npm run test:boarding` for the boarding, attendance, and route-save timing tests.

## Student messages, emergency maps, and nursery GPS

Parent Home includes **Message driver** on each assigned child's card. Conversations live in `driverChats/<driver ID>/<student Firebase key>` and display the student's name and ID in the driver's **Chat** tab. Drivers can reply. Chat requires an active student with a linked parent UID and driver ID; absent children retain chat access. Writes recheck the assignment and preserve student identity. The updated database rules grant each parent access only to their own child's conversation and each driver access to their own inbox.

Driver Home accepts an optional emergency message. **Swipe right to alert** sends when the warning handle reaches the right edge and is released. Taps, left swipes, and incomplete or interrupted drags do not send; the handle returns to the start. Sending locks the control against duplicate alerts and resets it after success or failure. Screen reader users can use the increase action and confirm the alert. Sending requests a fresh GPS fix and stores the captured position with the alert on the assigned route. If GPS fails, a shared position up to two minutes old is used; otherwise the message is still sent without coordinates. Parent alerts cover all children's routes. Tap an alert, its banner, or an emergency notification to open a map showing the captured alert position, latest shared bus position, and saved nursery destination. GPS absence and map read errors are shown explicitly. Realtime delivery and local notifications work while the parent app is running; remote push delivery with the app closed requires a server push integration.

In Driver **Route**, use **Save nursery GPS location** at the nursery or **Choose on map** to set the destination. Parent **Pickup** also offers **Use my current location** and **Choose on map**. The map opens at the saved point or a nearby known location. Tap to place a pin, drag to adjust, then tap **Save this location**. Map selection does not request GPS permission; Cancel and Android back discard the unsaved selection, and a failed save keeps the picker open for retry. Nursery points save to `nurseryLocations/<driver ID>`; pickup points save to `routePickupLocations/<route ID>/<parent UID>` with the linked student IDs. Existing access rules apply. Parent tracking and emergency maps show the nursery separately from the moving bus. A route's existing destination coordinates are a fallback on the normal tracking map until a nursery location is saved.

Check both location options on a phone with GPS allowed and denied, tap/drag and cancel without saving, reopening the saved point, a failed save and retry, and switching children's routes. For emergency alerts, check taps, short/left swipes, interrupted drags while scrolling, a full right swipe, duplicate attempts while sending, success/failure reset, and screen reader confirmation.

Publish the root `firebase.database.rules.json` before using these features. Run `npm run test:boarding`, `npx tsc --noEmit`, and `npm run lint`. Verify two signed-in phones for parent/driver messaging, GPS permission failures, alerts across siblings on different routes, notification taps, and nursery markers. Native camera, GPS, and notification behavior requires physical-device verification.
