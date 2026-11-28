# Asset Vault

Een persoonlijke app voor je vermogen, verkoopvoorraad en inkomsten. Het is een installeerbare PWA die
**volledig lokaal** op je gsm draait. Er is geen server, geen account en geen analytics.

> ⚠️ **Deze repository is publiek.** Zet hier nooit echte data, backups (`.avault`), CSV-exports of keys in.
> De `.gitignore` blokkeert de bekende bestandstypes, maar controleer altijd wat je commit.

## Wat de app doet

| Module | Inhoud |
|---|---|
| **Dashboard** | Totaal vermogen met samenstelling (bank, crypto, voorraad, optioneel persoonlijke assets), dagelijkse evolutie, inkomsten en winst per maand en per bron, aandachtspunten |
| **Voorraad** | Items met foto's, staat, aantal, aankoopprijs, extra kosten, geschatte waarde, opslagplaats; 7 statussen; snel invoeren (foto → naam → prijs); bulkaankoop exact verdelen |
| **Verkoop** | Listings per platform (vraag- en minimumprijs, link), verkoop met netto winst, marge, ROI en dagen tot verkoop; andere listings offline halen; retour |
| **Bank en cash** | Rekeningen, snel saldo aanpassen, CSV-import met kolomkeuze en dubbeldetectie, interne overschrijvingen herkennen |
| **Inkomsten** | Bronnen (loon, freelance…), eenmalig of terugkerend; verkopen en crypto tellen automatisch, zonder dubbels |
| **Crypto** | Koop, verkoop, swap, transfer, fee, reward; gemiddelde aankoopprijs, gerealiseerde en ongerealiseerde winst; 18 decimalen; koersen via CoinGecko met cache |
| **Netwerk en kennis** | Connecties met aanbod, contact, opvolgdatum; leveranciers, inkoopplekken, skills, ideeën; tags, score 1–5, koppelbaar aan items en inkomstenbronnen. Telt niet mee in het vermogen |
| **Backup** | Versleuteld bestand met alles (ook foto's), delen naar je cloud, herstellen; CSV-export per module |

Met *Meer → Opslag en privacy → Demodata laden* kun je alles uitproberen met verzonnen gegevens. Dat gaat alleen bij een lege voorraad.

## ⚠️ Belangrijk: gedeelde opslag op github.io

Alle GitHub Pages-sites onder hetzelfde account delen **dezelfde origin** (`https://<gebruiker>.github.io`).
Op die origin delen ze ook IndexedDB, localStorage en service workers. Een andere Pages-site onder je account
(bijvoorbeeld `<gebruiker>.github.io/een-ander-project/`) kan met een paar regels JavaScript al je Asset
Vault-data lezen of wissen. Dat geldt ook voor code van iemand anders die je in zo'n project opneemt.

Je hebt drie mogelijkheden:

1. **Publiceer geen andere Pages-sites** onder dit GitHub-account. Dit is de eenvoudigste oplossing.
2. Gebruik een **apart GitHub-account** of een aparte organisatie, alleen voor deze app.
3. Koppel een **eigen (sub)domein** aan deze repository, bijvoorbeeld `vault.jouwdomein.be`. Dat is een eigen
   origin. Zet dan in de workflow `BASE_PATH: /`.

> Let op: als je van adres wisselt, begint de app op het nieuwe adres leeg. Maak dus eerst een backup en zet
> die daarna op het nieuwe adres terug.

## Privacy en beveiliging

- Alle data en foto's staan in IndexedDB op je toestel. De app vraagt persistente opslag aan; de status zie je in
  *Meer → Opslag en privacy*.
- Er worden geen externe scripts of stylesheets geladen. Een strikte Content Security Policy (meta-tag in de
  build) laat alleen verbindingen toe met de app zelf en met `api.coingecko.com`, voor de crypto-koersen vanaf
  fase d.
- De app vraagt of bewaart nooit bankwachtwoorden, seed phrases of private keys.

## Backup

*Meer → Backup en herstel*

1. Kies een backupwachtwoord van minstens 10 tekens en tik op **Maak backup**.
2. Tik op **Delen naar cloud…** en kies Google Drive, OneDrive, … Lukt delen niet, gebruik dan **Download**.
3. Om terug te zetten: **Kies backupbestand**, vul het wachtwoord in, tik op **Controleer backup**, vink de
   bevestiging aan en tik op **Vervang data door backup**.

Het bestand is versleuteld met AES-256-GCM. De sleutel wordt met PBKDF2-SHA256 (600.000 iteraties) uit je
wachtwoord afgeleid. **Ben je het wachtwoord kwijt, dan is de backup onbruikbaar.** Bewaar het in een
wachtwoordmanager. Is je laatste backup ouder dan 7 dagen, dan toont het dashboard een waarschuwing.

Sommige toestellen kunnen geen binair bestand delen. Dan deelt de app automatisch een tekstversie
(`.avault.txt`), die je ook gewoon kunt terugzetten.

## GitHub Pages aanzetten (eenmalig)

1. Maak op GitHub een **nieuwe repository** aan, bijvoorbeeld `asset-vault`. Maak ze *Public*, want Pages is
   gratis voor publieke repo's. Vink **niets** aan: geen README, geen .gitignore.
2. Ga in de repository naar **Settings → Pages**.
3. Kies onder **Build and deployment → Source** de optie **GitHub Actions**.
4. Push de code (zie hieronder). Het tabblad **Actions** toont dan de workflow *Test en deploy*. Die voert eerst
   alle tests uit en publiceert daarna.
5. Na ±3 minuten staat de app op `https://<gebruiker>.github.io/<reponaam>/`.
   Voor deze repository is dat **https://ti84plus25-bit.github.io/Asset-Vault/**. Let op de hoofdletters.

Een push naar `main` wordt alleen gepubliceerd als alle tests slagen.

### Code pushen (eerste keer)

```powershell
git remote add origin https://github.com/<gebruiker>/asset-vault.git
```

```powershell
git push -u origin main
```

Bij de eerste push opent Windows een venster om in te loggen bij GitHub.

## Op het beginscherm zetten (Android, Chrome)

1. Open **https://ti84plus25-bit.github.io/Asset-Vault/** in **Chrome**.
2. Tik op het menu **⋮** (rechtsboven) en kies **App installeren**. Staat die optie er niet, kies dan
   **Toevoegen aan startscherm** → **Installeren**.
3. Open de app voortaan via het icoon *Vault*. Ze opent dan schermvullend en werkt ook zonder internet.
4. Ga naar **Meer → Opslag en privacy** en controleer dat *Persistente opslag* op **Actief** staat. Staat die
   nog op *Niet actief*, tik dan op **Persistente opslag aanvragen**.

Komt er een nieuwe versie uit, dan verschijnt bovenaan **Nu vernieuwen**. Je data blijft behouden.

## Ontwikkelen

Vereist Node.js 24 of nieuwer.

```powershell
npm install
```

```powershell
npm run dev
```

| Commando | Wat |
|---|---|
| `npm test` | Unittests: geldbedragen, datums, migraties, backup/herstel (inclusief fout wachtwoord en beschadigde of afgekapte bestanden) |
| `npm run build` | Typecheck en productiebuild |
| `npm run test:e2e` | Playwright op 375 px (Android): navigatie, CSP, geen horizontale scroll, volledige flow backup → wissen → herstellen |
| `npm run icons` | Iconen opnieuw genereren |

### Regels voor data

- Geld wordt overal bewaard als **gehele centen**, nooit als float. Crypto-hoeveelheden worden decimale strings
  met minstens 18 decimalen.
- Schemawijzigingen komen **alleen** als nieuwe versie in `src/db/migrations.ts`. Tabellen worden nooit
  verwijderd en dezelfde migratie zet ook oude backups om. `migrations.test.ts` bewaakt dit.
