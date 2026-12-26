---
layout: ../../../layouts/AcademyExtendedLessonLayout.astro
module: "06"
---

**Cilj učenja:** Dokazati isporuku narudžbine, pravilno meriti poslovanje i rešiti konkretan problem. **Vreme rada:** 60–90 minuta (orijentaciono). **Rezultat:** evidencija isporuke, tabela pokazatelja i sledeća odluka o testiranju.

## 1. Rezultat i kriterijum prihvatanja
Pre prodaje definiši sadržaj datoteke, obim, preduslove i način isporuke. Digitalni paket treba da može da se otvori na drugom uređaju. Proveri PDF stranice, tabele, linkove i uputstva pre isporuke. U personalizovanom izveštaju jasno označi nepoznate podatke.

Primer: izmišljeni AutoDanini izveštaj sadrži pitanja za prodavca, nedostajuću dokumentaciju i kontrolnu listu pripreme kupovine. Ne sadrži potvrđeni fizički pregled vozila niti garanciju protiv prevare.

## 2. Plaćanje nije isporuka
Otvorena naplata, potvrđeno plaćanje i preuzeta datoteka različiti su događaji. Kod automatizovane isporuke osloni se na stanje plaćanja koje je provereno na serveru kod platnog provajdera, ne na prikaz stranice o uspehu. Koristi jedinstvenu referencu narudžbine i spreči višestruko kreiranje rezultata kad isti događaj stigne ponovo. Testiraj u okruženju provajdera za testiranje, bez stvarnog novca i podataka kupaca.

| Događaj | Očekivano ponašanje |
|---|---|
| Plaćanje odbijeno | Nema pristupa plaćenom proizvodu |
| Plaćanje potvrđeno | Isporuka ovlašćenom kupcu |
| Dupliran događaj | Nema druge evidentirane isporuke |
| Neuspešna isporuka | Evidentirana greška i oporavak |
| Povraćaj sredstava | Provera završnog stanja i pristupa prema pravilima |

Omogući dostupan kanal podrške. Evidentiraj problem, odgovornost, odgovor i završetak. Povraćaj sredstava nije uspešna prodaja.

## 3. Pokazatelji bez pogrešnog poistovećivanja
**Izmišljeni primer za vežbu** za isti period i kanal, ne rezultati DANINI-ja:

| Pokazatelj | Vrednosti | Proračun |
|---|---|---|
| Posete stranici | 200 | Izmerene posete |
| Kvalifikovani upiti | 10 | 10 ÷ 200 = 5 % |
| Potvrđene prodaje | 2 | 2 ÷ 10 = 20 % |
| Prihod pre poreza/povraćaja | 80 € | 2 × 40 € |
| Direktni troškovi (pretpostavka s naknadama) | 8 € | 2 × 4 € |
| Doprinos pokriću pre fiksnih troškova i rada | 72 € | 80 − 8 |

Prihod nije dobit. Sopstveni rad, porezi, fiksni troškovi i povraćaji evidentiraju se posebno. Ako je imenilac nula, stopa se ne može izračunati. Prikazi i klikovi u pretrazi, posete, upiti, narudžbine, potvrđena plaćanja i isporuke moraju ostati odvojeni. U analitičke događaje ne unosi lične podatke.

## 4. Otkloni usko grlo
Iz 200 poseta i dve prodaje ne možeš zaključiti gde je problem. Deset kvalifikovanih upita može ukazivati na nejasnu ponudu, pogrešnu publiku ili neispravan obrazac. Najpre proveri greške koje možeš uočiti. Potom promeni samo jedan faktor, npr. kako prikazuješ šta se konkretno isporučuje. Unapred zapiši period, ciljnu metriku i uslov zaustavljanja. Mali uzorak daje signal, ne dokaz uzročnosti.

> Zadatak A: Proveri ovu anonimnu evidenciju isporuke prema dogovorenim kriterijumima. Odvoji dokaz, odstupanje i otvorena pitanja.

> Zadatak B: Izračunaj zadate pokazatelje. Razlikuj potvrđena plaćanja, povraćaje, prihod i doprinos pokriću. Ako nedostaje imenilac, označi stopu kao nepoznatu.

> Zadatak C: Predloži tačno jedno unapređenje koje proizlazi iz izmerenih vrednosti. Navedi potreban dokaz, period merenja i uslov za odustajanje. Bez predviđanja zarade.

## 5. Praktičan zadatak
Popuni radni list za izmišljenu ili sopstvenu anonimizovanu narudžbinu. Proveri datoteke na drugom uređaju. Simuliraj odbijeno plaćanje, duplirani događaj i neuspešnu isporuku uz jasnu evidenciju. Izračunaj dve stope i doprinos pokriću iz svojih ili jasno označenih izmišljenih podataka. Odredi jednu sledeću izmenu. STOP: bez širenja prodaje dok nisu provereni pristup, plaćanje, povraćaj i stvarna isporuka.

**Izvori:** [Stripe isporuka nakon naplate](https://docs.stripe.com/checkout/fulfillment), [Stripe webhook događaji](https://docs.stripe.com/webhooks), [Google Search Console izveštaj o učinku](https://support.google.com/webmasters/answer/7576553). Primeri platnog provajdera su tehnički materijal za učenje, ne potvrda aktivne integracije.

**Kreirano uz AI.** Primeri i brojevi služe vežbanju, ne predstavljaju ostvarene prihode.
