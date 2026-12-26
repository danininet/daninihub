---
layout: ../../../layouts/AcademyExtendedLessonLayout.astro
module: "05"
---

**Cilj učenja:** Bezbedno izvršiti ponovljiv poslovni zadatak pomoću pravila i ciljane AI podrške. **Vreme rada:** 75–100 minuta (orijentaciono). **Rezultat:** mapa procesa, struktura ulaza i pet test slučajeva.

## 1. Izaberi jedan proces
Izaberi ponovljiv postupak, ne kompletno preduzeće. Primer: mala zanatska firma dobija upit „100 komada do petka“. Nedostaju materijal, dimenzije, mesto isporuke i tačan datum. Zadatak je da se označe nedostajući podaci i pripreme dodatna pitanja, a ne da se izmisli cena ili automatski pošalje obavezujuće obećanje.

## 2. Odvoji programska pravila od AI-ja
| Korak | Pogodan postupak | Rezultat |
|---|---|---|
| Prijem i obavezna polja | Pravila | Validno ili dodatno pitanje |
| Duplirani zahtevi | Jedinstveni ključ i provera stanja | Jedna obrada |
| Višejezički slobodan tekst | AI po potrebi | Strukturiran nacrt |
| Cena, količina, limit | Proveren proračun | Proverljiva vrednost |
| Potvrda i slanje | Odgovorno ljudsko odobrenje | Proverena odluka |

Koristi AI samo kada je njegova pomoć opravdana obradom jezika ili složenim tumačenjem. Za egzaktne proračune i fiksne uslove pouzdanija su pravila koja ne troše AI pozive. Poveži rezultat sa ulazom pomoću jedinstvenog ID-a predmeta.

## 3. Definiši tok i ograničenja
Prijem → validacija → označavanje nedostajućih podataka → nacrt → stručna potvrda → evidentirana isporuka. Definiši stanja: otvoreno, potrebna dopuna, nacrt, odobreno, završeno, greška. Prekoračenje vremena nije uspeh. Privremene greške ponavljaj ograničeno, a trajno nedostajuće podatke traži od korisnika. Ponovni pokušaj sa istim ID-em ne sme izazvati drugo plaćanje ili duplu isporuku.

Primer AutoDanini: oglas bez dokaza o istoriji vozila daje rezultat „istorija nepoznata“. AI ne sme izmišljati istoriju VIN-a, vlasnike niti tehničko stanje. Rezultat služi pripremi provere, ne zamenjuje pregled vozila.

## 4. Pet testova pre primene
| Test slučaj (izmišljen) | Očekivani rezultat |
|---|---|
| Potpun upit | Proverljiv nacrt |
| Nedostaje količina ili rok | Dodatno pitanje; bez obećanja |
| Isti ID dva puta | Samo jedna obrada |
| AI ne odgovara | Evidentirana greška, bez slanja |
| Nema odobrenja | Nacrt ostaje blokiran |

Zapiši ulaz, očekivano stanje, zatečeno stanje, uspeh/neuspeh i korekciju. Uspešan AI poziv nije dokaz uspešne obrade ni isporuke.

## 5. Privatnost i troškovi
Prvo testiraj sa izmišljenim poslovnim podacima. U AI čet ne unosi pristupne ključeve, lozinke, dokumente kupaca ili nepotrebne lične podatke. Pre stvarne primene utvrdi odgovornost, prava pristupa, svrhu, rok čuvanja i pravni osnov. Meri AI pozive i stvarne troškove, ograniči broj ponovnih pokušaja i zaustavi proces kad dostigne odobren limit.

> Zadatak A: Izdvoji isključivo količinu, materijal, dimenzije, rok i mesto isporuke. Za nepoznate vrednosti koristi null. Uz svako polje navedi ulazni tekst; bez dopunjavanja.

> Zadatak B: Pripremi najviše tri neutralna pitanja o podacima koji nedostaju. Daj samo nacrt. Bez cene, obećanja i slanja.

> Zadatak C: Proveri nacrt prema pet test slučajeva. Označi neproverene zahteve kao otvorene i predloži programsko pravilo umesto AI poziva kad je dovoljno.

## 6. Praktičan zadatak
Popuni radni list za svoj proces. Izvrši pet testova ručno ili sopstvenim odobrenim alatom. Kriterijumi: ispravna obavezna polja, ponovljen ulaz bez duplog rezultata, nijedna neproverena eksterna radnja, evidentiranje greške. STOP: bez stvarne automatizacije dok nisu rešeni odobrenje, prava na obradu podataka i ponovljivost.

**Izvori:** [NIST profil upravljanja rizikom generativnog AI-ja](https://nvlpubs.nist.gov/nistpubs/AI/NIST.AI.600-1.pdf), [GDPR čl. 5/6](https://eur-lex.europa.eu/eli/reg/2016/679/oj). NIST dokument je dobrovoljna pomoć u upravljanju rizikom, ne sertifikat. Proveri zahteve za svoju primenu.

**Kreirano uz AI.** Obrazovni sadržaj; ne predstavlja dokaz stvarno izvršene DANINI automatizacije.
