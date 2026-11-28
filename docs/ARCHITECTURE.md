# Arhitektura

## Pregled

```
Browser (React SPA) ──/api──▶ NestJS REST API ──Prisma──▶ PostgreSQL
        │                         │
        └──/uploads──────────────▶ static files (backend/uploads)
                                  └──(faza 4)──▶ Fiscal adapter ──▶ odobreni L-PFR / V-PFR
```

## Backend (`backend/src`)

| Modul | Odgovornost |
|---|---|
| `auth` | prijava, refresh rotacija, globalni `AuthGuard` (JWT + dozvole), katalog dozvola i uloga (`permissions.ts`) |
| `users` | korisnici, uloge, lokacije |
| `company` | firma, podešavanja, lokacije, magacini, PDV kategorije |
| `products` | proizvodi, kategorije, brendovi, definicije atributa, slike, lookup, poređenje |
| `dashboard` | KPI i grafikoni (SQL agregacije, Europe/Belgrade) |
| `audit` | `AuditService.log()` — poziva se unutar iste transakcije kao poslovna izmena |
| `common` | paginacija, upload, sekvence dokumenata, filter grešaka, util (GTIN, PIB) |

Principi:
- **Razdvajanje po kompaniji:** svaki upit filtrira `companyId` iz tokena.
- **Greške kao i18n ključevi:** API vraća `{ message: "products.skuExists" }`, frontend prevodi.
- **Transakcije:** svaka izmena + audit zapis u jednoj transakciji.
- **Numeracija dokumenata:** `DocumentSequence` sa zaključavanjem reda (bez rupa i duplikata).
- **Atributi:** `AttributeDefinition` po kategoriji, nasleđivanje kroz stablo, tipizovane vrednosti (`ProductAttribute.valueText/valueNumber/valueBoolean`).
- **Istorija cena:** svaka promena zatvara prethodni zapis (`validTo`) i otvara novi.

## Frontend (`frontend/src`)

- `services/api.ts` — fetch klijent, access token u memoriji, automatski single-flight refresh.
- `hooks/useAuth.ts` — Zustand store, `useCan()` za dozvole u UI-ju.
- `layouts/navigation.ts` — meni; moduli sa `phase` su označeni kao planirani.
- `locales/{sr,en}/*.json` — 12 namespace-a; test proverava identične ključeve.

## Bezbednost

- bcrypt (12 rundi), JWT 15 min, refresh 7 dana (httpOnly, SameSite=Strict, path `/api/auth`), detekcija ponovne upotrebe refresh tokena.
- Zaključavanje naloga (5 pokušaja / 15 min), rate limit (globalno 300/min, prijava 10/min).
- Helmet, CORS whitelist, `ValidationPipe` (whitelist + forbidNonWhitelisted), upload samo JPG/PNG/WEBP do 5 MB sa nasumičnim imenima.
- Nabavne cene vidljive samo uz `products.view_cost`; korisnici bez te dozvole ne mogu ni da ih prepišu.
- Audit log sa redakcijom osetljivih polja.

## Baza

Svi modeli iz specifikacije postoje od prve migracije (`prisma/migrations/*_init`), da bi kasnije faze dodavale logiku bez lomljenja šeme.
