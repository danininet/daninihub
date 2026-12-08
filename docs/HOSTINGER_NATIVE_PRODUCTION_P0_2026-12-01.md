# Hostinger Native Production P0

Odobrenje vlasnika od 01.12.2026. omogućava izvršenje P0 uz zabranu eksternog slanja, javne naplate i Cloudflare hosting deploya. Odluka DANINI-HOSTING-2026-11-30 ostaje operativna. Polazni commit je `f1a8daef`. P0 koristi postojeći Hostinger plan i integracije. Nema novih pretplata ni API ključeva.

## Konfiguracija Hostinger izdanja

| Oblast | Uslovi za aktiviranje |
| --- | --- |
| Domen | Funkcionalni paket i `HOSTINGER_PUBLIC_DOMAIN_ENABLED=true`. Samo `daninihub.com` prima javne funkcionalne zahteve. `www` preusmerava GET i HEAD sa putanjom i upitom. |
| B2B | `HOSTINGER_B2B_PUBLIC_ENABLED=true`, postojeća MySQL konekcija, tri različite tajne `TOKEN_SECRET`, `RATE_SECRET`, `DIRECTOR_HMAC_SECRET` (svaka najmanje 32 znaka), postojeći Turnstile par za akciju `b2b-intake` i kanonski hostname, postojeći `BREVO_API_KEY`, verifikovani `DANINI_BREVO_SENDER` i `DANINI_NOTIFY_TO`. Brevo ključ se ne prosleđuje B2B handleru dok važi zabrana slanja. |
| Direktor | Postojeći HMAC ključ samo u serverskom alatu. Ako se koristi postojeći Access, zajedno podesiti `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` i `DIRECTOR_EMAIL` i proveriti da audience pripada aplikaciji portala. |
| Business | `HOSTINGER_BUSINESS_PUBLIC_ENABLED=true` uz postojeći verifikovani Brevo ključ, pošiljaoca, primaoca i Turnstile. Javni mail handler ostaje zatvoren dok nema posebnog odobrenja za `HOSTINGER_OUTBOUND_MAIL_APPROVED=true`. |
| Academy | `HOSTINGER_ACADEMY_PUBLIC_ENABLED=true`, `HOSTINGER_ACADEMY_PUBLIC_INVITES` i zasebna `HOSTINGER_ACADEMY_PUBLIC_SECRET` od najmanje 48 znakova. Koristi postojeći Brevo i Turnstile. Izdavanje javnog OTP-a zavisi od istog odobrenja za slanje. |
| AI | Postojeći `HOSTINGER_WORKERS_AI_TOKEN`, postojeći Turnstile i `HOSTINGER_AI_PUBLIC_ENABLED=true`. `HOSTINGER_AI_SPEND_APPROVED=true` zahteva odobren budžet. Site Assistant i Vehicle imaju zasebne prekidače. Academy AI zavisi od pozivnog Academy režima. B2B priprema nacrt pravilima. |

U hPanelu čuvati tajne isključivo kao zaštićene env vrednosti. Odvojiti Hostinger MySQL identitete, bazu i rezervne kopije za QA i LIVE gde je to moguće u okviru postojećeg plana. Adapter dodatno odvaja tabele i zaključavanja po prefiksima `danini_b2b_qa_` i `danini_b2b_prod_`. QA koristi izdvojene izvedene autentifikacione tajne. Proveriti minimalne SQL privilegije nad pripadajućim tabelama i mogućnost kreiranja potrebne šeme pri prvom startu.

## Obavezna regresiona kontrola produkcionog izdanja

1. Pre objave zabeležiti aktivni Hostinger deployment, Git commit i prethodno izdanje za rollback. U hPanelu napraviti inventar naziva promenljivih i vrednosti javnih prekidača, bez kopiranja tajni. Proveriti da paket zadržava produkcioni MySQL, Brevo, Turnstile par za `daninihub.com`, listu pozvanih korisnika i postojeći Hostinger Cron. Za OTP je potreban zaseban `HOSTINGER_ACADEMY_OTP_APPROVED`; dozvola za Business slanje je `HOSTINGER_OUTBOUND_MAIL_APPROVED`.
2. Pre objave pokrenuti postojeće regresione testove i test Hostinger paketa. Posle objave uporediti konfiguraciju sa inventarom i potvrditi commit iz zapisa izdanja ili hPanel istorije ako javni marker nedostaje. Proveriti Hostinger sigurnosni skener za aktivno izdanje.
3. Na javnom domenu proći DE/SR AutoDanini, Business i kontakt formulare. Koristiti odobrene testne naloge, prepoznatljiv testni identifikator i stvarnu Turnstile proveru. Za svaki tok potvrditi prijem i automatsku potvrdu tamo gde je predviđena. Proveriti OTP prijavu pozvanog korisnika, panel, čuvanje, ponovno učitavanje, izvoz i odjavu. Proveriti ponašanje bez sesije u okviru postojećih pravila pristupa.
4. Na postojećem Hostinger Cron rasporedu potvrditi dva stvarna ciklusa Gmail obrade. U prvom proveriti klasifikaciju označenog testnog upita i zapis rezultata, a u drugom da isti Gmail ID ne proizvodi novi zapis. Ručno pokretanje je dijagnostika, dok stvarni raspored dokazuju Cron zapisi.
5. U evidenciju izdanja uneti datum, commit, jezik, očekivani i stvarni rezultat i bezbedan identifikator testa. Pad ili neprovereni obavezni tok ostavlja izdanje bez operativnog odobrenja. Kod potvrđene regresije primeniti postupak oporavka ispod i ponoviti kontrolu.

## Oporavak na Hostingeru

- U postojećem Hostinger Cronu pokretati `node hostinger-b2b-recovery.cjs` iz Node direktorijuma izdanja sa istim produkcionim okruženjem. Svako pokretanje uzima do 25 predmeta za nastavak i označava do 100 isteklih pregleda. Izlaz prijavljuje samo brojače. Ponovljene greške traže proveru kroz autentifikovani portal.
- MySQL transakcije obuhvataju prijem i dokument, reviziju i arhivu, odluku i audit. Potvrđena odluka koja čeka završni korak ostaje dostupna Cronu. Jedinstveni ključ predmeta i tipa poruke sprečava višestruke outbox upise. `authorization_hold` znači da poruka nije poslata i nema automatskog puštanja zadržanih poruka.
- Pre promene sačuvati identitet poslednjeg funkcionalnog Hostinger izdanja, njegov paket, konfiguraciju bez tajnih vrednosti i proverenu MySQL rezervnu kopiju. U izolovanom Hostinger okruženju vratiti kopiju i pokrenuti potvrđeni paket. Proveriti isti revizijski marker, privatne rute, DE/SR i oporavak nezavršene obrade. Ako novo izdanje zakaže, isključiti njegove javne prekidače i Cron i vratiti prethodno Hostinger izdanje. Sačuvati novije MySQL upise za usaglašavanje. Ne prepisivati produkcionu bazu starijom kopijom.
- Ovaj paket ne pristupa legacy Cloudflare D1 i R2 kroz B2B adapter. Sačuvati inventar i proveriti čitljivost rezervne kopije pre prelaska. Vlasnikov potvrđeni inventar od 01.12.2026. obuhvata 5 predmeta, 5 evidencija dokumenata, 15 audit zapisa, 15 Workflow događaja i 10 outbox redova.
- Pre DNS promene proveriti oba hosta na Hostingeru uz važeći TLS, status i telo `robots.txt`, kanonske URL-ove i svaku `loc` stavku iz sitemap-a, postojeća preusmerenja, privatne putanje i odsustvo javne naplate. Sačuvati MX, SPF, DKIM, DMARC i Brevo zapise. Prikaz 200 sam ne potvrđuje obradu forme, bazu ili isporuku.

Sledeća provera je funkcionalni MySQL i Cron test ovog izdanja u izolovanom Hostinger okruženju, pa proba vraćanja izdanja pre DNS-a. Vrednosti tajni i podaci predmeta ne pripadaju PR-u, logovima i izveštaju.
