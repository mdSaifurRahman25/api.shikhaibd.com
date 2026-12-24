# ShikhaiBD LMS — Core REST API (`api.shikhaibd.com`)

**ShikhaiBD (`shikhaibd.com`)** is a full-stack, multi-tenant Learning Management System (LMS) SaaS engineered for Bangladeshi coaching centers, schools, madrasas, and independent online educators.

This repository contains the **Core LMS Backend API** built with **Node.js, Express 5, TypeScript (ESM `NodeNext`), MongoDB/Mongoose 9, Zod, Better Auth, SSLCommerz, and EPS**.

---

## Live Links

- **Core LMS Web App**: https://app.shikhaibd.com
- **Core REST API**: https://api.shikhaibd.com (Health: https://api.shikhaibd.com/health)
- **Public Marketing Website**: https://shikhaibd.com
- **CMS Backend**: https://webbackend.shikhaibd.com

---

## Problem Statement & Solution

**Problem:** Bangladeshi educators, coaching centers, and madrasas struggle with fragmented workflows—managing students in spreadsheets, collecting fees manually via bKash screenshots, sharing unprotected video links in Facebook groups, and paying USD-billed foreign LMS platforms that lack local BDT gateways.

**Solution:** ShikhaiBD delivers a unified, multi-tenant LMS where any instructor can launch an academy on a free subdomain (`<slug>.shikhaibd.com`) on Day 1, connect a white-label custom domain (`youracademy.com`) anytime, publish gated video/PDF/Q&A courses with atomic seat limits, and collect BDT payments automatically via **SSLCommerz** and **EPS**.

---

## User Roles & Features (5-Role RBAC)

| Role | Core Capabilities |
| --- | --- |
| **Student** | Browse/search/filter/sort/paginate courses, enroll, pay online via SSLCommerz or EPS, track enrollment status, unlock gated video/notes/PDF lessons & Q&A comments, view dashboard & printable invoices, submit support tickets. |
| **Instructor** | Full CRUD on own courses (strict server-side ownership enforcement), manage enrolled students (`Paid → Approved → Completed / Cancelled`), view real earnings stats, configure multi-tenant academy branding, subdomain, and custom domain. |
| **Moderator** | Tenant-scoped academy staff (`tenantInstructorId`) authorized to review enrollments and moderate student Q&A for their assigned academy. |
| **Support** | Platform support staff authorized to view and reply to user support tickets. |
| **Admin** | View all users, change roles across all 5 roles, block/unblock accounts, verify instructor custom domains, monitor platform-wide courses/enrollments/payments, view 6-month revenue chart analytics, and resolve support tickets. |

---

## Demo / Test Credentials

Seed the database cleanly with `npm run reset-seed`:

| Role | Login URL | Email | Password / Notes |
| --- | --- | --- | --- |
| **Super Admin** | https://app.shikhaibd.com/login | `admin@shikhaibd.com` | `Admin@1234` — Full platform control, 360° business analytics, payouts & AI Brain |
| **Instructor (Academy Owner)** | https://jahangirkabir.shikhaibd.com/login | `instructor@shikhaibd.com` | `Instructor@1234` — Owns `jahangirkabir.shikhaibd.com` + 5 courses |
| **Instructor #2 (Academy Owner)** | https://shikhai-bd-academy.shikhaibd.com/login | `academy1@shikhaibd.com` | `Academy@1234` — Owns `shikhai-bd-academy.shikhaibd.com` + 5 courses |
| **Student** | https://jahangirkabir.shikhaibd.com/login | `developerzonebd123@gmail.com` | Or sign up with Email OTP / Google Sign-In on any academy storefront |

---

## Tech Stack

- **Runtime & Framework**: Node.js, Express 5, TypeScript (`NodeNext` ESM)
- **Database & ODM**: MongoDB + Mongoose 9
- **Validation**: Zod (request body & query validation middleware)
- **Authentication**: Email/Password (`bcryptjs`) + 6-digit OTP + Google OAuth (**Better Auth** bridged to server-issued `HttpOnly` JWT)
- **Documents & Email**: `pdfkit` (Official PDF Invoices & Verified PDF Certificates) + `nodemailer` (Central & Tenant Custom SMTP)
- **AI Assistant**: Hybrid OpenRouter RAG (`deepseek/deepseek-chat` for text + `google/gemini-2.0-flash-001` for photo analysis) backed by MongoDB `AiKnowledge` & `AiQueryLog`
- **Security**: `helmet`, `cors` (multi-tenant wildcard origin matcher), `cookie-parser`, `morgan`
- **Payments (BDT)**: **SSLCommerz** (Sandbox/Live v4 + Validation API) & **EPS** (HMAC-SHA512 `x-hash` + Bearer Token + Transaction Verification API)

---

## JWT Token Storage & Security Justification

- **Web App (`app.shikhaibd.com` & `*.shikhaibd.com`)**: Stored in an **`HttpOnly`, `Secure` (in production), `SameSite=Lax` cookie** (`shikhai_token`) scoped to `COOKIE_DOMAIN=.shikhaibd.com`.
  - **Why `HttpOnly` Cookie instead of `localStorage`?** `localStorage` is readable by any JavaScript running on the page, making it vulnerable to XSS token theft. An `HttpOnly` cookie is inaccessible to `document.cookie`, automatically accompanies cross-subdomain requests across `app.shikhaibd.com` and tenant subdomains, and is verified against live MongoDB `isBlocked` and `role` status on every request in `verifyToken`.
- **Mobile App (`mobile.shikhaibd.com` — Expo)**: Stored in hardware-backed **`expo-secure-store`** and sent via `Authorization: Bearer <token>`.

---

## Key Architecture Decisions & Reasoning

1. **Modular MVC Architecture (`src/modules/<feature>/`)**:
   Every domain (`auth`, `courses`, `enrollments`, `payments`, `dashboard`, `support`, `tenants`, `users`) is cleanly separated into `*.model.ts`, `*.validation.ts`, `*.service.ts`, `*.controller.ts`, and `*.routes.ts`. Business logic stays in services, keeping controllers thin and testable.
2. **Atomic Seat-Limit Reservation & Double-Enrollment Prevention**:
   - Before checkout, `createEnrollment` blocks duplicate active enrollments for `(studentId, courseId)`.
   - Upon server-verified payment, `reserveCourseSeatAtomically` executes a single atomic MongoDB `Course.findOneAndUpdate({ _id, $expr: { $lt: ["$enrolledCount", "$seatLimit"] } }, { $inc: { enrolledCount: 1 } })`. This eliminates race-condition overselling when two students pay for the final seat simultaneously.
3. **Server-to-Server Payment Verification & Idempotency**:
   - Browser redirects to `/payment/success` are never trusted. SSLCommerz callbacks verify `val_id` directly against SSLCommerz's Validator API, and EPS callbacks verify `merchantTransactionId` against `CheckMerchantTransactionStatus`.
   - A shared idempotent `fulfillVerifiedPayment()` guard ensures concurrent `success` redirects and `IPN` webhooks can never double-reserve a seat or double-activate a subscription.

---

## Local Development

```bash
npm install
cp .env.example .env
npm run seed
npm run dev
```

Build for production:

```bash
npm run build
npm start
```
