# MaratonHUB

Vite aplikacija za organizaciju volontera Beogradskog maratona. Interfejs koristi JavaScript, HTML i CSS. PHP API pristupa SQLite bazi i proverava prijavu koordinatora.

## Pokretanje

Za lokalni rad su potrebni Node.js 24 i PHP 8.3 ili noviji sa ekstenzijama `pdo_sqlite` i `mbstring`. Otvori terminal u direktorijumu `MaratonHUB` i pokreni sledeće komande.

```sh
npm install
npm run dev
```

Otvori adresu koju Vite prikaže u terminalu. Prvi put napravi nalog koordinatora. `npm run build` pravi paket za hosting, a `npm run preview` pokreće njegov lokalni pregled sa istom bazom i nalogom. Ako `php` nije na `PATH`-u, postavi `MARATONHUB_PHP` na putanju PHP izvršne datoteke na kojoj su ekstenzije već podešene.

## Objava na Hostinger-u

1. Pokreni `npm run build`. U folderu `dist` biće frontend i `api/` sa PHP datotekama.
2. U Hostinger File Manager-u otvori korenski folder za `maraton.vilag.app`. Otpakuj sadržaj builda tako da `index.html`, `index.php`, `assets/` i `api/` budu na istom nivou i potvrdi zamenu postojećih fajlova. Korenski `index.php` prikazuje početnu stranicu. API je u folderu `api`, pa `https://maraton.vilag.app/api/index.php?route=session` treba da vrati JSON.
3. Proveri da sajt koristi PHP 8.3 ili noviji i da su uključene ekstenzije `pdo_sqlite` i `mbstring`.
4. Na sajtu izaberi imejl i lozinku za koordinatora. Pri prvom podešavanju unesi kod iz lokalnog `.data/hostinger-setup.txt`. Sačuvaj taj fajl lokalno. U build je upisan samo heš koda.

Hostovana baza i nalog su odvojeni od lokalne razvojne baze. API smešta hostovanu bazu van `public_html`, u `.maratonhub/` kod odgovarajućeg Hostinger domena. Nove objave menjaju aplikacione fajlove, a zapisi i nalog ostaju u tom direktorijumu.

## Korisnički put od prijave do rasporeda

Koordinator unosi prijave, priprema punktove i pravi smene za konkretan datum. Na prvom pokretanju raspored je prazan. Za vežbu su već uneti primeri volontera i punktova.

1. Otvori **Volonteri → Dodaj volontera**. Unesi ime, imejl i željenu ulogu. Kada volonter potvrdi dolazak, uredi prijavu i izaberi status **Potvrđen**.
2. U delu **Punktovi** izaberi postojeći punkt ili klikni **Dodaj punkt** i unesi naziv, lokaciju i uobičajeno zaduženje. Za probu možeš da napraviš punkt „Okrepa kod cilja”.
3. Na tom punktu klikni **Dodaj smenu**. Punkt i njegovo zaduženje su unapred izabrani. Unesi naziv smene, izaberi datum i termin (recimo 08.00–10.00) i stavi kapacitet na 1. Sačuvaj smenu.
4. Klikni **Otvori raspored** na punktu, pa **Otvori smenu** pored novog termina. Izaberi potvrđenog volontera i klikni **Rasporedi**. Popunjenost će se promeniti sa 0/1 na 1/1. Volonter može da radi više smena ako im se termini ne preklapaju.
5. U delu **Punktovi** proveri da piše **Popunjen**, a na **Pregledu** proveri ukupan broj slobodnih mesta. Osveži stranicu da proveriš da su punkt, smena i dodela sačuvani.

Isti tok je dostupan u aplikaciji pod **Uputstvo**.

## Stranice i provere

- **Pregled**, **Volonteri**, **Raspored smena**, **Punktovi** i **Uputstvo** imaju sopstvene putanje i dostupni su iz navigacije. Na telefonu su glavne stranice u donjoj traci, a Uputstvo je na vrhu.
- Volonteri, punktovi i smene mogu da se dodaju, pregledaju, menjaju i brišu. Iz smene može da se ukloni pojedinačno zaduženje, a punkt sa postojećim smenama može da se obriše kada se njegove smene premeste ili uklone.
- Forma za volontera uključuje tekstualna polja, padajuće liste, radio dugmad za način kontakta i polje za potvrdu da volonter volontira prvi put. Probaj imejl bez znaka `@` ili izaberi kontakt telefonom i ostavi broj prazan. JavaScript će prikazati grešku i zaustaviti čuvanje.
- Flexbox i Grid raspoređuju komponente na užim i širim ekranima.

## Pozivnice za koordinatore

Prvi koordinator vidi **Koordinatori** u bočnom meniju, odnosno **Nalozi** u donjoj navigaciji na telefonu. Unese imejl osobe koju poziva, klikne **Napravi pozivnicu**, zatim **Kopiraj link** i prosledi ga toj osobi. Link važi 48 sati i služi za kreiranje jednog naloga sa tim imejlom. Aktivnu pozivnicu može i da opozove.

Pozvani koordinatori mogu da rade sa volonterima, punktovima i smenama. Prvi koordinator upravlja pozivnicama direktno na hostovanom sajtu. Pri prelasku sa verzije sa jednim nalogom postojeći nalog dobija ulogu prvog koordinatora, a baza zadržava njegove prijave i postojeće sesije.

## Čuvanje podataka

Lokalni SQLite fajl `.data/maratonhub.sqlite` nastaje pri prvom pokretanju. Tabele `volunteers`, `points`, `shifts` i `assignments` čuvaju prijave, punktove, termine i dodelu volontera. `GET /api/index.php?route=workspace` učitava podatke, a `PUT` na istu adresu proverava i upisuje promene u jednoj transakciji. Obe operacije zahtevaju prijavu. Verzija radnog prostora sprečava da stariji prikaz prepiše novije izmene.

Prvi put kad otvoriš aplikaciju sa praznom bazom, ona može da uveze ručno dodate podatke iz prethodne verzije u istom pregledaču. Oznaka pročitanih obaveštenja čuva se u `localStorage`.

Datoteka baze je isključena iz Git-a. Za novu test bazu možeš da postaviš promenljivu `MARATONHUB_DB` na drugu putanju pre pokretanja servera.

## Fotografija

Fotografija prikazuje Beogradski maraton 2021. na Brankovom mostu. Autor je Srđan Popović, a u aplikaciji se koristi umanjena verzija koja se prikazuje sa isečenim ivicama u zavisnosti od veličine ekrana. [Original na Wikimedia Commons](https://commons.wikimedia.org/wiki/File:34_BG_maraton_002.jpg) · [Licenca CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
