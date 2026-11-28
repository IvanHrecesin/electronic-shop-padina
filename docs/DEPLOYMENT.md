# Deployment

> Produkciono puštanje je predviđeno za fazu 10. Ovaj dokument opisuje pripremljenu osnovu.

## Lokalna produkciona simulacija

```bash
docker compose up -d postgres
npm run db:deploy && npm run db:seed      # migracije se pokreću sa hosta/CI-ja (Prisma CLI nije u runtime image-u)
docker compose --profile app up -d --build
```

> Napomena: Dockerfile-ovi su pripremljeni, ali `docker compose --profile app` build još nije testiran — to je deo faze 10.

Web: http://localhost:8080 (Nginx servira SPA i prosleđuje `/api` i `/uploads` na API).

## Produkcija – kontrolna lista

- [ ] HTTPS terminacija na reverse proxy-ju (Let's Encrypt ili sertifikat hostinga); `NODE_ENV=production` uključuje `Secure` kolačiće.
- [ ] Jake, jedinstvene vrednosti za `POSTGRES_PASSWORD`, `JWT_ACCESS_SECRET`, `SEED_ADMIN_PASSWORD` (seed odbija primer lozinke u produkciji).
- [ ] `CORS_ORIGIN` = produkcioni domen.
- [ ] Dnevni backup baze (`pg_dump`) i volumena `padina_uploads`, čuvan van servera i šifrovan; probni restore.
- [ ] Sertifikati/bezbednosni elementi PFR-a van repozitorijuma i baze.
- [ ] GitHub `production` environment sa obaveznim odobrenjem za `deploy.yml`.
