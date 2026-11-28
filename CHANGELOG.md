# Changelog

Format: [Keep a Changelog](https://keepachangelog.com/), verzionisanje: [SemVer](https://semver.org/).

## [Unreleased]

### Added – Faza 3 (u toku)
- Kupci: fizička i pravna lica (PIB sa kontrolnom cifrom, jedinstven po firmi), pretraga po imenu i prezimenu, firmi, telefonu, e-mailu, PIB-u i mestu, profil sa istorijom kupovina, uređaja, garancija, isporuka, servisa i povrata.
- Zaštita podataka o ličnosti: svaki pregled profila kupca se beleži, a brisanje anonimizuje lične podatke i u ranijim audit zapisima, dok se zakonski obavezni dokumenti zadržavaju.

## [0.1.0] - 2026-11-28

### Added – Faza 1 (osnova)
- Monorepo (npm workspaces): NestJS API, React/Vite web, Prisma.
- Kompletna PostgreSQL šema za sve module (UUID, Decimal novac, indeksi, soft delete, razdvajanje po kompaniji) i inicijalna migracija.
- Autentifikacija: bcrypt, JWT access token (15 min, samo u memoriji), rotirajući refresh token u httpOnly kolačiću, detekcija ponovne upotrebe tokena, zaključavanje naloga posle 5 neuspešnih prijava, promena lozinke.
- RBAC: 46 granularnih dozvola, 9 sistemskih uloga, ograničenje po lokacijama; korisnici i uloge u Podešavanjima.
- Audit log za sve izmene; rate limiting; Helmet; validacija ulaza.
- Dvojezični interfejs (sr-Latn podrazumevano, en), 12 namespace-a, jezik se pamti po korisniku.
- Dashboard: 13 KPI pokazatelja i 9 grafikona računatih uživo iz baze, tabelarni prikaz svakog grafikona, nedavne aktivnosti.
- Podešavanja: podaci firme i logo, opšta podešavanja, lokacije, magacini, PDV kategorije, korisnici, moj nalog.

### Added – Faza 2 (katalog)
- Proizvodi: pretraga, filteri, sortiranje, skeniranje barkoda (EAN/SKU/interna šifra/varijanta/serijski broj), istorija cena, kretanja zaliha, nabavki, serijski brojevi po statusu.
- Fleksibilne tehničke specifikacije po kategoriji sa nasleđivanjem (frižideri, zamrzivači, veš mašine, sušilice, sudomašine, šporeti, rerne, ploče, klime, TV, mali aparati).
- Kategorije (stablo, arhiviranje, slike, dodela brendova), brendovi (logo, ovlašćeni servis).
- Više fotografija po proizvodu, štampa deklaracija 70×50 mm sa barkodom, poređenje do 4 proizvoda.
- Zaštita nabavnih cena dozvolom `products.view_cost`.

### Tests
- Backend: 10 unit + 16 API testova (Supertest nad PostgreSQL), frontend: 26 testova, Playwright: 5 scenarija.
