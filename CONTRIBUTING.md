# Doprinos projektu

## Grane

- `main` – produkciono stabilan kod
- `develop` – integraciona grana
- `feature/*`, `fix/*`, `release/*` – rad na izmenama (iz `develop`)

Nikad `force push`. Ne brišite tuđe izmene. Push na GitHub samo uz odobrenje vlasnika projekta.

## Commit poruke – Conventional Commits

```
feat(pos): implement appliance sales
feat(products): add appliance specifications
fix(inventory): correct serial number tracking
docs(readme): update setup steps
test(api): cover refresh token rotation
```

## Pre pull requesta

```bash
npm run typecheck
npm test
npm run test:e2e
```

## Pravila

- Svaki tekst u interfejsu ide kroz i18next — ključ mora postojati u `sr` **i** `en` (test to proverava).
- Backend je izvor istine za cene, popuste, poreze i zalihe.
- Svaka promena zaliha mora imati dokument i audit zapis; nema ručnog „podešavanja” stanja.
- Fiskalni podaci samo iz odgovora odobrenog PFR-a.
- Novac je uvek `Decimal` (nikad `float`) u bazi i na serveru.
- Ne komitujte `.env`, sertifikate, PIN-ove bezbednosnih elemenata, dump-ove baze, otpremljene fajlove ni lične podatke.
