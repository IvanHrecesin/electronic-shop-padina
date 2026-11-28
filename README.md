# Electronic Shop Padina

Profesionalni maloprodajni **POS + ERP + fiskalni** sistem za prodavnicu bele tehnike, kućnih aparata i elektronike (Republika Srbija).

> Interfejs: srpski (latinica, podrazumevano) i engleski · Valuta: RSD · Vremenska zona: Europe/Belgrade

## Stanje razvoja

| Faza | Sadržaj | Status |
|---|---|---|
| 1 | Arhitektura, baza (svi modeli), autentifikacija, RBAC, layout, sr/en, dashboard | ✅ završeno |
| 2 | Katalog: proizvodi, kategorije, brendovi, specifikacije po kategoriji, slike, barkod, deklaracije, poređenje | ✅ završeno |
| 3 | POS, korpa, plaćanja, popusti, kupci, istorija prodaje | 🔄 kupci završeni, kasa u toku |
| 4 | Fiskalizacija (adapter za odobreni PFR) | planirano |
| 5 | Zalihe, magacini, serijski brojevi, nabavka, prijem robe | 🔄 dobavljači, prijem robe, zalihe i serijski brojevi završeni; narudžbenice, prenosi i popis slede |
| 6 | Garancije i servis | planirano |
| 7 | Isporuke | planirano |
| 8 | Finansije, kase/smene, zaposleni, izveštaji | planirano |
| 9–10 | Analitika, bezbednosni pregled, backup, produkcija | planirano |

Moduli iz kasnijih faza su vidljivi u meniju sa oznakom **F3–F8** i otvaraju stranicu koja jasno kaže da modul još nije isporučen (bez lažnih dugmadi).

## Tehnologije

- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS 4, komponente u shadcn/ui stilu (Radix), React Router, TanStack Query, Zustand, React Hook Form + Zod, Recharts, i18next
- **Backend:** NestJS 11, Prisma 6, PostgreSQL 17, REST + Swagger, Helmet, rate limiting
- **Testovi:** Vitest, React Testing Library, Supertest (nad PostgreSQL test bazom), Playwright
- **Infrastruktura:** Docker Compose (PostgreSQL, Redis), Dockerfile-ovi + Nginx, GitHub Actions

## Pokretanje (razvoj)

Preduslovi: Node.js ≥ 20.12, Docker Desktop.

```bash
cp .env.example .env              # zatim promenite SVE lozinke i tajne
npm install
npm run db:up                     # PostgreSQL + Redis u Dockeru
npm run db:deploy                 # primena migracija
npm run db:seed                   # dozvole, uloge, kategorije, brendovi, PDV, prvi administrator
npm run db:seed:demo              # (opciono, samo razvoj) 6 DEMO proizvoda bez zaliha
npm run dev                       # API :4000 + web :5173
```

- Aplikacija: http://localhost:5173 — prijava podacima `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD` iz `.env`. **Odmah promenite lozinku** (Podešavanja → Moj nalog).
- Swagger: http://localhost:4000/api/docs (samo van produkcije)

## Testovi

```bash
npm test                          # backend unit + frontend (Vitest)
npm run test:e2e                  # API testovi nad bazom padina_test
npm run test:e2e -w frontend      # Playwright (potreban pokrenut `npm run dev`)
npm run typecheck
```

## Struktura

```
backend/src/     auth, users, company, products (katalog), dashboard, audit, common, prisma
frontend/src/    modules/, components/, layouts/, locales/{sr,en}/, hooks/, services/
prisma/          schema.prisma, migracije, seed.ts, seed-demo.ts
docs/            arhitektura, fiskalizacija, deployment
```

Detalji: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) · [docs/FISCALIZATION.md](docs/FISCALIZATION.md) · [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)

## Važna pravila

- Fiskalni podaci se **nikad ne izmišljaju** — popunjavaju se isključivo iz odgovora odobrenog PFR-a.
- Zalihe se menjaju **samo kroz dokumente** (prijem, prodaja, prenos, popis) uz audit trag.
- Pravni podaci firme (PIB, MB, adresa, račun) i garantni rokovi se unose u Podešavanjima — sistem ih ne izmišlja.
- Nikad ne komitovati `.env`, sertifikate, bezbednosne elemente, baze ili lične podatke kupaca.
