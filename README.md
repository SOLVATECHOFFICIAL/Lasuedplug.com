# Epe Market Plug (`epemarketplace.com`)

**The Official Community & Campus Marketplace for Epe, LASUED, LASU, YABATECH Epe, and Augustine University.**

---

## 1. Project Overview

**Epe Market Plug (Epe Marketplace)** is a mobile-first Progressive Web App (PWA) built for students, campus vendors, riders, landlords, and local businesses across **Epe, Lagos State** — connecting **LASUED Epe**, **LASU Epe**, **YABATECH Epe**, **Augustine University (Ilara-Epe)**, **Government Technical College (Odomola)**, and surrounding Epe communities in one trusted platform.

### Core Capabilities
- **Marketplace & Campus Stores:** Buy and sell electronics, textbooks, fashion, food, and hostel essentials, or run a verified Storefront with physical shop GPS coordinates and opening hours.
- **Services & Delivery Directory:** Discover trusted services (repairs, tailoring, hair, laundry, tutoring) and campus-to-town delivery riders across Epe zones.
- **Accommodation & Roommates:** Browse off-campus lodges, hostels, and self-contained rooms with address-privacy protection and verified Roommate Matching.
- **Verified Seller Direct Publishing:** ID-verified sellers and service providers publish new listings and edits immediately without waiting in the moderation queue.
- **Featured Spotlight Promotions:** Verified sellers can enquire to pin top listings to the Featured Deals strip, approved and scheduled by Admin.
- **Instant Profile Avatars & Multi-Layer Cache:** Synchronous avatar priming + IndexedDB hydration + Service Worker CacheStorage (`epemarketplug-images-v2`) for fast mobile loading across reloads and poor networks.

> **Independent Platform Disclaimer:** Epe Market Plug is an independent, community-built platform created for residents and students across Epe. It is not officially affiliated with, endorsed by, or operated by LASUED, LASU, YABATECH, or Augustine University administration.

---

## 2. Developer Credits

**Designed and built by Oyeyemi Solomon.**

- **Founder & Lead Developer:** Oyeyemi Solomon — founder of **SOLVATECH**.
- **Organization:** SOLVATECH
- **Direct Contact / Platform Support:** `09049979183` ([Chat on WhatsApp](https://wa.me/2349049979183))

---

## 3. Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Frontend Framework** | React 18, TypeScript, Vite |
| **Styling & UI** | Tailwind CSS, `lucide-react` icons |
| **Routing** | React Router v6 (`react-router-dom`) |
| **Authentication** | Firebase Authentication (Email/Password) |
| **Database & Caching** | Cloud Firestore (v10 Modular SDK with IndexedDB + client SWR + SW CacheStorage) |
| **Media & Compression** | Client-side image compression (`browser-image-compression`) & Cloudinary/Firebase Storage support |
| **Background Search & Matching** | Groq AI (`groq-sdk`) for silent natural-language search expansion & category matching |
| **Hosting & CI/CD** | Vercel (auto-deployed from GitHub) |

---

## 4. How to Run Locally

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Create `.env.local` from `.env.example`:**
   ```bash
   cp .env.example .env.local
   ```

3. **Start the development server (port `3000`):**
   ```bash
   npm run dev
   ```

4. **Verify tests, type-checking, lint, and production build:**
   ```bash
   npx tsx --test src/lib/*.test.ts
   npm run lint
   npm run build
   ```

---

## 5. Deploying Firestore Rules & Indexes

Whenever `firestore.rules` or `firestore.indexes.json` is updated:
- **Via Firebase Console:** Copy `firestore.rules` into **Firebase Console -> Firestore Database -> Rules** and click **Publish**.
- **Via Firebase CLI:**
  ```bash
  firebase deploy --only firestore:rules,firestore:indexes
  ```

---

## 6. SEO & Google Indexing

- **Metadata (`index.html` & `SeoHead.tsx`):** Configured for `https://epemarketplace.com/` with Open Graph cards, Twitter cards, and Schema.org structured data (`WebApplication`, `WebSite`, `Organization`) tailored for Epe Marketplace and Epe campuses.
- **Crawler Files (`public/`):**
  - `public/robots.txt` allows indexing and points crawlers to `https://epemarketplace.com/sitemap.xml`.
  - `public/sitemap.xml` lists all primary public routes (`/`, `/marketplace`, `/services`, `/accommodation`, `/roommates`, `/delivery`, `/about`, `/suggestions`, `/safety`, `/terms`, `/privacy`).
- **Google Search Console:** Verify `https://epemarketplace.com` and submit `https://epemarketplace.com/sitemap.xml`.
