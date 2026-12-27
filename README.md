<div align="center">

# Sonny Travel — Enterprise Global Travel & CRS Booking Platform

**A production-grade Central Reservation System (CRS) & Online Travel Agency (OTA) platform built with React 19, Vite 8, Tailwind CSS v4, Zustand, Framer Motion, Leaflet, and Firebase.**

[![React 19](https://img.shields.io/badge/React-19.2-1E4D45?style=for-the-badge&logo=react&logoColor=white)](https://react.dev/)
[![Vite 8](https://img.shields.io/badge/Vite-8.0-B8502C?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-181613?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![Firebase](https://img.shields.io/badge/Firebase-Firestore_%26_Auth-D49B54?style=for-the-badge&logo=firebase&logoColor=181613)](https://firebase.google.com/)
[![Tests](https://img.shields.io/badge/Unit_Tests-37%2F37_Passing-1E4D45?style=for-the-badge&logo=node.js&logoColor=white)](#quality-assurance--testing)
[![ESLint](https://img.shields.io/badge/ESLint_10-0_Errors-1E4D45?style=for-the-badge&logo=eslint&logoColor=white)](#quality-assurance--testing)
[![i18n](https://img.shields.io/badge/i18n-EN_%2F_AR_(RTL)-B8502C?style=for-the-badge)](#editorial-design-system--bilingual-ux)

</div>

---

## Overview

Most travel demos behave like basic e-commerce storefronts (static stock counter, single price, binary checkout). **Sonny Travel** is engineered as a full **Enterprise Central Reservation System (CRS)** modeled after industry leaders such as **Booking.com**, **GetYourGuide**, **Viator**, and **FareHarbor**:

- **Zero Runtime Mock Data:** Powered by **76 live Firestore tours across 46 countries & 6 continents**, live scheduled departures, live promo codes, and **5 free, keyless, CORS-enabled global APIs**.
- **Per-Departure Inventory & 10-Minute TTL Seat Holds:** Real date-slotted departures with atomic temporary holds during checkout to eliminate overselling and race conditions.
- **4-Step Manifest Checkout & Simulated Stripe Payments:** Full passenger manifest collection, saved traveler profiles, tiered packages (`Standard / Deluxe / Private`), age-tier fares (`Adults / Children / Infants`), add-ons, promo validation, and automatic refund rollback on transaction conflict.
- **Self-Service "Manage My Booking" Portal:** Interactive reservation timeline, scannable **QR Digital Boarding Pass**, atomic self-service **Reschedule**, passenger/pickup editing, **Policy-Based Cancellation Calculator**, **E-Ticket PDF** (with tour photo & QR), **Tax Invoice PDF**, and **`.ics` Calendar Export**.
- **Admin Operations & Dispatch Command Center:** Departure scheduler, passenger manifest viewer with **UTF-8 CSV Export** (Arabic-ready for Excel) & print view, **QR / Reference Check-In Scanner**, promo manager, and an immutable **Operational Audit Log**.
- **Zero-Trust Security Rules:** Server-enforced payment proofs, pricing/tax/promo integrity, `getAfter()` atomic inventory accounting, strict RBAC, and append-only audit logs deployed live to Cloud Firestore.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["React 19 + Vite 8 SPA (Feature-Based Clean Architecture)"]
        UI["Discovery (Grid + Leaflet Map + Compare) · 4-Step Checkout · Booking Portal · Admin Ops"]
        Stores["Zustand Stores (auth · destination · booking · currency · theme · i18n)"]
        Core["CRS Core Services (departure · hold · promo · payment · pricing · policy · QR · PDF · ICS)"]
        Cache["HTTP Client (In-Flight GET Dedup + Bounded Memory & localStorage TTL Cache)"]
    end

    subgraph Firebase["Firebase Cloud Backend (Zero-Trust Rules Enforced)"]
        Auth["Firebase Authentication (Email/Password + Google OAuth)"]
        FS[("Cloud Firestore\ntours · departures · holds · bookings\npromoCodes · reviews · auditLogs · users/travelers")]
        Rules["firestore.rules (RBAC · Server Pricing Math · Atomic getAfter Seat Checks)"]
    end

    subgraph FreeAPIs["100% Free & Keyless External APIs"]
        RC["REST Countries v3.1"]
        OM["Open-Meteo (Geocoding & 5-Day Forecast)"]
        FX["Frankfurter ECB (Live Exchange Rates)"]
        WM["Wikipedia & Wikimedia Commons (Curated Landmark Media)"]
        OSM["OpenStreetMap (Leaflet Map Tiles & Overpass POIs)"]
    end

    UI --> Stores --> Core
    Core --> Auth
    Core --> Rules --> FS
    Core --> Cache
    Cache --> RC & OM & FX & WM & OSM
```

---

## Booking Lifecycle & Race-Safe Checkout Flow

### Reservation State Machine

```mermaid
stateDiagram-v2
    [*] --> held: "Checkout opens (10-min TTL Seat Hold)"
    held --> expired: "Timer expires / User exits"
    held --> confirmed: "Stripe payment authorized + Atomic TX"
    confirmed --> rescheduled: "Self-service atomic departure swap"
    rescheduled --> confirmed: "New departure confirmed"
    confirmed --> checked_in: "Admin/Guide verifies QR at check-in"
    checked_in --> completed: "Tour completed (Verified Review unlocked)"
    confirmed --> cancelled: "Policy Engine computes refund (100% / 50% / 0%)"
    confirmed --> no_show: "Admin marks no-show"
    expired --> [*]
    cancelled --> [*]
    completed --> [*]
    no_show --> [*]
```

### Two-Phase Atomic Booking & Automatic Refund Rollback

```mermaid
sequenceDiagram
    actor Traveler
    participant Checkout as CheckoutPage (Hold TTL)
    participant Payment as Simulated Stripe Engine
    participant Store as bookingStore (In-Flight Lock)
    participant FS as Firestore runTransaction + Rules

    Traveler->>Checkout: Opens /checkout/:tourId
    Checkout->>FS: acquireHold() — Locks seats for 10:00 (holds/ + heldSeats++)
    Traveler->>Store: Submits Manifest + Add-Ons + Promo + Card
    Store->>FS: Pre-check live server availability (fromServer: true)
    Store->>Payment: Authorize Simulated PaymentIntent (Luhn + Expiry + CVC)
    alt Card Declined
        Payment-->>Traveler: Abort cleanly (0 Firestore writes, 0 PDF)
    else Payment Authorized (pi_sim_...)
        Store->>FS: Atomic TX: Verify seatsLeft & departure capacity → Write booking → Decrement seats → Convert hold → Increment promo → Write auditLog
        alt Race Condition / Sold Out / Rule Rejection
            FS-->>Store: Transaction Aborted
            Store->>Payment: simulateRefund(paymentIntentId) → re_sim_...
            Payment-->>Traveler: Automatic Refund Issued (Zero Ghost Booking, Zero PDF)
        else Transaction Committed
            FS-->>Traveler: Confirmed Booking + Live QR Boarding Pass + Gated PDF & .ics
        end
    end
```

---

## Key Capabilities

### 1. Discovery, Interactive Map & Tour Comparison
- **76 Live Iconic Landmark Tours** across 46 countries & all 6 continents with strict landmark-only photography filtering (rejects street crowds, selfies, maps, flags, and diagrams).
- **Interactive Map View (`Leaflet + OpenStreetMap`):** Keyless global map plotting destinations with custom currency-formatted price pills and quick preview popups.
- **Side-by-Side Tour Comparison:** Compare up to 3 tours across pricing, duration, cancellation policy, package tiers, rating, seats, and inclusions.
- **Verified Traveler Reviews:** Reviews from customers with confirmed/checked-in/completed bookings earn a `Verified Traveler` badge alongside 4 sub-ratings (`Guide`, `Value`, `Organization`, `Hospitality`).
- **Live Destination Intelligence:** Real-time weather & 5-day forecast (`Open-Meteo`), nearby landmarks (`Overpass`), country profiles (`REST Countries`), and multi-currency conversion (`Frankfurter ECB`).

### 2. Enterprise 4-Step Checkout & Pricing Engine
- **Departure Picker:** Real scheduled departures per tour displaying date ranges, assigned guides, seasonal multipliers (`1.0x`, `1.1x`, `1.15x`), and live seat occupancy (`Open` / `Limited` / `Sold Out`).
- **Live 10-Minute Seat Hold Banner:** Reserves seats atomically in Firestore while the traveler completes checkout, with expiry recovery (`Re-hold seats`) and automatic release on unmount.
- **Tiered Pricing & Add-Ons:**
  - **Package Tiers:** `Standard (1.0x)`, `Deluxe (1.28x)`, `Private VIP (1.65x)`.
  - **Traveler Age Tiers:** `Adults (100%)`, `Children (70%)`, `Infants (Free)`.
  - **Optional Add-Ons:** VIP Airport Transfer, Travel Insurance, Photography Pack, Fast-Track Access.
  - **Live Promo Codes:** Validated directly against Firestore `promoCodes` with usage caps, minimums, and expiry.
- **Passenger Manifest & Saved Travelers:** Per-passenger identity capture (full name, traveler type, passport/ID, dietary preference, hotel pickup) with one-click autofill from **Saved Travelers** managed in `/profile`.

### 3. Self-Service "Manage My Booking" Portal & Smart Vouchers
- **Dedicated Reservation Portal (`/bookings/:bookingId`):** Status timeline, departure countdown, live scannable **QR Boarding Pass**, inline passenger/pickup editor, atomic **Reschedule Modal** (swaps seats between departures in a single Firestore transaction), and a transparent **Cancellation Policy Modal** showing exact refund % and penalty before confirmation.
- **Strictly Payment-Gated Documents:**
  - **Luxury E-Ticket PDF (`jsPDF` dynamically imported):** Editorial A4 design embedding the tour's actual hero photograph, scannable QR Code, full passenger manifest, package/add-on ledger, and cancellation policy — strictly locked unless `status ∈ {confirmed, checked_in, completed}` and `paymentStatus === 'paid'`.
  - **Tax Invoice PDF:** Itemized financial receipt with payment proof (`paymentIntentId`, card brand & last 4).
  - **Calendar Export (`.ics`):** RFC 5545 calendar file for Google Calendar, Apple Calendar, and Outlook.

### 4. Admin Operations & Dispatch Command Center (`/admin`)
- **8 Operational Tabs:** `Tours` (CRUD + Live Wikimedia Catalog Sync), `Departures` (schedule management + 1-click 6-departure generator), `Manifests` (per-departure passenger dispatch table + **UTF-8 BOM CSV Export** + Print view), `QR Check-In` (live verification by QR JSON / `CHK-...` / `ST-...` with atomic `Checked-In` / `Completed` / `No-Show` transitions), `Bookings`, `Promo Codes`, `Audit Log` (immutable operational trail), and `Messages`.

---

## Editorial Design System & Bilingual UX

- **Mediterranean Editorial Dual Theme** (zero generic purple/neon gradients):
  - **Light Theme (Warm Limestone):** Limestone `#F6F3EC` · Alabaster `#FBF9F4` · Charcoal Ink `#181613` · Terracotta `#B8502C` · Deep Aegean Teal `#1E4D45`.
  - **Dark Theme (Espresso Obsidian):** Obsidian `#100F0D` · Smoked Walnut `#191714` · Warm Ivory `#F4EFE6` · Burnished Desert Gold `#D49B54`.
- **Full Bilingual Support (English LTR & Arabic RTL):** Instant language switching with automatic `dir="rtl"` / `dir="ltr"` layout mirroring and `Cairo` typography for Arabic.

---

## Live External APIs (100% Free & Keyless)

| Data Source | Purpose | API Key Required |
|---|---|---|
| **Firebase Firestore & Auth** | `tours`, `departures`, `holds`, `bookings`, `promoCodes`, `reviews`, `auditLogs`, `messages`, `users/{uid}/travelers` | Firebase Project (`.env.local`) |
| **REST Countries v3.1** | Live countries, flags, capitals, currencies, languages, regions | None (Free) |
| **Open-Meteo API** | City geocoding, current weather, and 5-day destination forecasts | None (Free) |
| **Frankfurter (ECB) API** | Live European Central Bank exchange rates for multi-currency display | None (Free) |
| **Wikipedia & Wikimedia Commons** | Landmark editorial descriptions, curated gallery, and fallback imagery | None (Free) |
| **OpenStreetMap (Leaflet + Overpass)** | Interactive global tour map tiles and nearby cultural POIs | None (Free) |

---

## Security & Performance Engineering

### Zero-Trust Security
- **Hardened & Live-Deployed [`firestore.rules`](./firestore.rules):**
  - Blocks unpaid or forged bookings (`paymentStatus == 'paid'`, strict `pi_sim_...` regex, brand/last4/paidAt verification).
  - Server-side pricing, tax (12%), service fee (\$29.99), promo cap, and atomic `getAfter()` seat decrement/restoration verification across `tours`, `departures`, `holds`, and `promoCodes`.
  - Strict PII isolation (`bookings`, `holds`, `users/{uid}/travelers` readable only by owner or verified admin; `auditLogs` append-only and admin-read only).
  - Prevents role self-escalation and enforces immutable payment/ownership fields.
- **Client Defenses:** Monotonic `authSessionVersion` session guard in `authStore.js`, strict `AdminRoute` & `ProtectedRoute`, URL/text sanitization (`sanitize.js`), and hardened HTTP headers (`HSTS`, `CSP`-ready headers, `Permissions-Policy`, `COOP`) in [`firebase.json`](./firebase.json) and [`vercel.json`](./vercel.json).

### Performance Optimization
- **Network Layer:** In-flight `GET` request deduplication + bounded memory & `localStorage` TTL caching in `httpClient.js`.
- **Media Pipeline:** `SmartImage.jsx` optimizes Wikimedia & Unsplash URLs by target width, caches resolved URLs, uses `IntersectionObserver` viewport gating, shimmer-to-fade transitions, and LCP `fetchPriority="high"` + next-slide preloading in `HeroSection.jsx`.
- **Rendering & Bundling:** `useDeferredValue`, `React.memo(TourCard)`, `content-visibility: auto`, 12-item pagination, dynamic `jspdf` / `ToursMapView` imports, and Vite 8 Rolldown function-based `manualChunks`.

---

## Project Structure

```text
sonny-travel/
├── firestore.rules                     # Zero-trust Firestore security rules (CRS + RBAC)
├── firebase.json                       # Firebase Hosting SPA rewrites & security headers
├── vercel.json                         # Vercel SPA rewrites & security headers
├── .env.example                        # Firebase environment variables template
├── tests/                              # Native Node.js unit test suite (37 tests / 10 suites)
│   ├── crs.test.js                     # Packages, age tiers, policies, promos, QR, .ics
│   ├── payment.test.js                 # Luhn, card brands, PaymentIntent, refunds, PDF gating
│   ├── pricing.test.js                 # Core booking pricing & tour validation math
│   └── searchTours.test.js             # Search, continent, price, availability & sorting
└── src/
    ├── App.jsx                         # Lazy-loaded routes including /checkout/:tourId & /bookings/:bookingId
    ├── core/
    │   ├── api/                        # httpClient, countriesApi, weatherApi, currencyApi, wikiMediaApi, attractionsApi, catalogSyncService
    │   ├── firebase/                   # config.js, auth.js, firestore.js (atomic CRS transactions)
    │   ├── i18n/                       # translations.js (EN/AR), useI18nStore.js
    │   ├── services/                   # departureService, holdService, promoService, paymentService
    │   ├── stores/                     # authStore, bookingStore, destinationStore, currencyStore, themeStore
    │   └── utils/                      # pricing, cancellationPolicy, qrCode, calendarExport, pdfTicket, sanitize, search
    ├── shared/components/              # Navbar, Footer, Layout, SmartImage, TiltCard, RouteGuards, ErrorBoundary, Loading
    └── features/
        ├── home/                       # HeroSection, AdvancedSearch, DestinationsSection, PopularToursSection, Stats, Testimonials, CTA
        ├── tours/                      # Tours, TourDetail, DepartureCalendar, ToursMapView, CompareDrawer, DestinationInsights, TourReviews
        ├── checkout/                   # CheckoutPage (4-step flow), PassengerManifestStep, AddOnsStep, PaymentStep, ConfirmationStep
        ├── bookings/                   # BookingDetail (Manage My Booking), RescheduleModal, CancelPolicyModal
        ├── profile/                    # Profile (+ Saved Travelers), MyBookings, Wishlist
        ├── admin/                      # AdminDashboard, DeparturesManager, ManifestView, CheckInScanner, PromoManager, AuditLogView
        ├── gallery/                    # Curated 6-continent iconic landmark photo gallery
        └── auth / about / contact / not-found
```

---

## Quick Start

### 1. Clone & Install
```bash
git clone https://github.com/mostafaelsonny/global-travel-booking-platform.git
cd global-travel-booking-platform
npm install
```

### 2. Configure Environment Variables
```bash
cp .env.example .env.local
```
Populate `.env.local` with your Firebase web app credentials:
```env
VITE_FIREBASE_API_KEY=your_firebase_api_key
VITE_FIREBASE_AUTH_DOMAIN=your_project.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=your_project_id
VITE_FIREBASE_STORAGE_BUCKET=your_project.firebasestorage.app
VITE_FIREBASE_MESSAGING_SENDER_ID=your_sender_id
VITE_FIREBASE_APP_ID=your_app_id
```

### 3. Deploy Firestore Security Rules
```bash
npx firebase-tools deploy --only firestore:rules
```

### 4. Run Locally
```bash
npm run dev
```

---

## Testing Checkout & Promo Codes (Sandbox)

The simulated Stripe engine processes **zero real charges** and supports instant autofill presets in checkout:

| Test Scenario | Card Number | Expected Behavior |
|---|---|---|
| **Approved Payment** | `4242 4242 4242 4242` | Authorizes `pi_sim_...`, commits atomic booking, unlocks QR Boarding Pass, E-Ticket PDF, Tax Invoice PDF & `.ics` |
| **Declined Payment** | `4000 0000 0000 0002` | Declines cleanly with **zero Firestore writes** and **zero PDF access** |

**Seeded Promo Codes:** `WELCOME10` (`10% off $500+`) · `SONNY150` (`$150 off $1,500+`) · `SUMMER15` (`15% off $2,000+`) · `VIP250` (`$250 off $3,500+`).

---

## Quality Assurance & Testing

```bash
npm test         # 37 / 37 passing (10 suites — CRS, pricing, policies, payments, PDF gating, search)
npm run lint     # ESLint 10 + React Hooks v7 (0 errors, 0 warnings)
npm run build    # Vite 8 production build with code-split chunks
npm run preview  # Preview production build locally
```

---

## Author

Built and architected by **Mostafa El-Sonny** ([@mostafaelsonny](https://github.com/mostafaelsonny)).
