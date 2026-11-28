# Fiskalizacija (plan za fazu 4)

Ovaj sistem je **ESIR** (elektronski sistem za izdavanje računa). On **nije** i nikada neće biti procesor fiskalnih računa.

## Uloge

| Komponenta | Ko je obezbeđuje |
|---|---|
| POS interfejs / ESIR | ovaj sistem |
| L-PFR ili V-PFR | odobreni dobavljač / Poreska uprava |
| Bezbedonosni element (smart kartica / sertifikat) | Poreska uprava — čuva se van repozitorijuma i van baze |

## Pravila implementacije

1. Prodaja se kreira kao `PENDING_FISCAL`; `COMPLETED` postaje **tek** kada PFR vrati potpisan račun.
2. `FiscalReceipt.requestPayload` i `responsePayload` čuvaju tačan zahtev i odgovor. Polja kao `invoiceNumber`, `verificationUrl`, `journal` popunjavaju se **samo** iz odgovora PFR-a.
3. Idempotentnost: `Sale.idempotencyKey` i `FiscalReceipt.requestId`.
4. Svi događaji (status uređaja, greške, ponovni pokušaji) idu u `FiscalEvent`.
5. Poreske oznake u `TaxCategory.label` moraju odgovarati stopama koje vraća PFR (status endpoint).
6. Podržati: promet, refundaciju, avans, refundaciju avansa, kopiju; offline rad prema važećim pravilima L-PFR-a.
7. `FiscalDevice.credentialsRef` sadrži samo **ime** tajne; sertifikati i PIN-ovi se nikad ne čuvaju u bazi niti komituju.

## Pre početka faze 4 potrebno od vlasnika

- Izbor odobrenog dobavljača (L-PFR uređaj ili V-PFR servis) i njegova tehnička dokumentacija.
- Pristup test (sandbox) okruženju.
- Provera važeće verzije tehničkog vodiča: https://www.purs.gov.rs/eFiskalizacija/tehnicki-vodic.html
