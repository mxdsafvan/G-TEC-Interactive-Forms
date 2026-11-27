# G-TEC Student Registration

Responsive QR-based student registration and administrator portal built with React, Vite, TypeScript, Tailwind CSS, and Supabase.

## What is included

- A G-CON 2026 boarding-pass flow at `/register/student-registration`, with study-goal selectors, WhatsApp capture, scratch-card reward, VIP token, WhatsApp sharing, and downloadable pass.
- Other active forms can use the general four-step public registration page at `/register/:slug`.
- Supabase Auth administrator sign-in and protected admin routes.
- Live dashboard metrics and district/course charts, student search/filter/edit/delete, and filtered Excel export.
- Registration form builder, active/inactive controls, public links, and downloadable QR PNGs.
- PostgreSQL schema, public registration RPC, admin-only row policies, and a starter G-TEC student form.

## Local setup

1. Install Node.js 20.19+ or 22.12+ and npm.
2. Install dependencies:

   ```sh
   npm install
   ```

3. Create a Supabase project. In **Project Settings → API**, copy the project URL and the **publishable/anon key**. Do not use a service-role key in the browser.
4. Copy `.env.example` to `.env.local` and set:

   ```dotenv
   VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   VITE_SUPABASE_ANON_KEY=YOUR_PUBLISHABLE_OR_ANON_KEY
   ```

5. Apply the migrations in order in the Supabase SQL Editor (or with the Supabase CLI): `202611230001_initial_schema.sql`, `202611230002_gcon_boarding_pass.sql`, `202611250001_gcon_coupon_rewards.sql`, and `202611250002_gcon_unique_phone.sql`. The G-CON coupon migration assigns one scratch-card coupon per registration, and the final migration prevents a WhatsApp number from registering more than once for G-CON 2026.
6. Create an administrator in **Authentication → Users**. Copy that user’s UUID, then add an administrator profile in the SQL Editor:

   ```sql
   insert into public.profiles (id, full_name, role)
   values ('AUTH_USER_UUID', 'G-TEC Administrator', 'admin');
   ```

   Administrator profiles are intentionally not self-service; only a project owner should assign the `admin` role.

7. Start the development server:

   ```sh
   npm run dev
   ```

The G-CON public form is `/register/student-registration`. Its QR links use the current site origin, so create or download production QR assets after deploying to the production origin.

## Validation and deployment

- `npm run build` runs the TypeScript project checks and creates the production bundle in `dist/`.
- `npm run lint` runs Oxlint.
- Deploy `dist/` to a static host, configure the two `VITE_SUPABASE_*` environment variables, and add an SPA rewrite so deep links such as `/register/student-registration` and `/admin/forms` return `index.html`.
- In Supabase Authentication settings, configure the production site URL and allowed redirect URLs. Keep RLS enabled; never ship a service-role key.
- Test the production QR URL from a mobile device and verify public submissions, source attribution, administrator access, and exports before distributing codes.

## Project structure

```text
src/
  auth/                 Supabase session and administrator role
  components/           Brand, admin shell, protected routes, feedback states
  lib/                  Supabase client, form validation, registration queries
  pages/                Public registration, login, overview, students, forms
  types/                Supabase database types
supabase/migrations/    PostgreSQL schema, RPC functions, RLS, starter form
```

General public submissions go through `submit_public_registration`; G-CON submissions use `submit_gcon_registration`, which validates the choices and mobile number and assigns the pass ID and booth perk in the database. Anonymous clients have no direct read or write access to student records. Form creation and field updates use the admin-only, transactional `save_registration_form` function.
