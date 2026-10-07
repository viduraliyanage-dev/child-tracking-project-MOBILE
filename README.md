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

## Location behavior

Expo Go supports foreground location sharing while the driver screen is open. The configured EAS development/production build uses `expo-task-manager` background GPS and an Android foreground service. While a trip is active, Android shows a persistent notification and location continues while minimized/locked. Expo Go cannot run this background service.

```bash
npx eas-cli build --profile development --platform android
```

## Student passes

The parent Profile tab displays a pass for every student linked to the signed-in account. Each QR code encodes the exact student ID as plain text, with the name, class, and student ID printed on the card. Tap a code to open a larger view for scanning. Codes are generated locally using `react-native-qrcode-svg`; no external QR service receives student data.

## Driver QR boarding

Drivers can open **Scan & board** from Home or **Scan student QR** in Children. The scanner reads the exact student ID printed on a parent pass. Only records with `accessStatus: "active"` and the signed-in driver ID qualify. Successful scans save `students/<Firebase record key>/status` as `boarded`; repeated scans show Already boarded. Parent Home and student passes update through their existing realtime subscription. Children includes All / Waiting / Boarded counts and filters, plus Mark waiting for the next trip.

Publish the updated root `firebase.database.rules.json` before using boarding: drivers need the new restricted status read/write rules. Existing development/production app binaries must be rebuilt to include Expo Camera and its camera permission; Expo Go includes the camera module. Test on a physical phone with camera access and internet connectivity.

## Automatic route points and daily absence

During an active trip, foreground and background GPS publishing saves a current route point after each 10-minute interval. The schedule persists across app restarts and pauses when the trip stops. The assigned route is looked up at save time; points are idempotent per trip/time slot, and failed saves retry without stopping live tracking. The Route tab shows the last automatic save and retains Save a route point now. A save happens on the first fresh GPS update after the interval; background delivery may be delayed by the phone OS. Expo Go requires the app to remain open; background operation needs a development/production build.

Each child card on Parent Home has Absent today / Mark present. Absence expires at the next midnight in Asia/Colombo. Absent children are excluded from available driver counts, boarding, and pickup markers; a shared parent pickup remains if any linked child is available. QR codes cannot board absent children. Updated Firebase rules restrict attendance writes to the linked parent and check absence again when a driver saves boarding. Publish the updated root firebase.database.rules.json to enable these changes.

Run `npm run test:boarding` for the boarding, attendance, and route-save timing tests.

## Student messages, emergency maps, and nursery GPS

Parent Home includes **Message driver** on each assigned child's card. Conversations live in `driverChats/<driver ID>/<student Firebase key>` and display the student's name and ID in the driver's **Chat** tab. Drivers can reply. Chat requires an active student with a linked parent UID and driver ID; absent children retain chat access. Writes recheck the assignment and preserve student identity. The updated database rules grant each parent access only to their own child's conversation and each driver access to their own inbox.

Driver Home accepts an optional emergency message. **Send emergency alert** requests a fresh GPS fix and stores the captured position with the alert on the assigned route. If GPS fails, a shared position up to two minutes old is used; otherwise the message is still sent without coordinates. Parent alerts cover all children's routes. Tap an alert, its banner, or an emergency notification to open a map showing the captured alert position, latest shared bus position, and saved nursery destination. GPS absence and map read errors are shown explicitly. Realtime delivery and local notifications work while the parent app is running; remote push delivery with the app closed requires a server push integration.

In Driver **Route**, stand at the nursery and tap **Save nursery GPS location**. This requests a fresh fix and saves `nurseryLocations/<driver ID>`, with updates restricted to that driver or an admin. Parent tracking and emergency maps show the nursery separately from the moving bus. A route's existing destination coordinates are a fallback on the normal tracking map until nursery GPS is saved.

Publish the root `firebase.database.rules.json` before using these features. Run `npm run test:boarding`, `npx tsc --noEmit`, and `npm run lint`. Verify two signed-in phones for parent/driver messaging, GPS permission failures, alerts across siblings on different routes, notification taps, and nursery markers. Native camera, GPS, and notification behavior requires physical-device verification.
