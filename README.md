# Duso Express

Minecraft-Shop für unseren Create-Server. Bezahlt wird in Dias.

## So geht er online

Die Webseite liegt auf GitHub. Bestellungen, Leute und Preise liegen in einer kostenlosen Supabase-Datenbank, denn GitHub Pages allein kann nichts speichern.

### 1. Datenbank anlegen
1. Auf <https://supabase.com> einen Account machen und ein neues Projekt anlegen (Region: Frankfurt).
2. Links **SQL Editor** öffnen, den ganzen Inhalt von `schema.sql` einfügen und **Run** drücken.

### 2. Webseite verbinden
1. In Supabase in den Projekt-Einstellungen die **Project URL** und unter **API Keys** den **Publishable key** kopieren.
2. Beides in `config.js` zwischen die Anführungszeichen einfügen.

**Niemals den Secret key eintragen.** Der Publishable key darf öffentlich sein, dafür ist er gemacht.

### 3. Auf GitHub hochladen
1. Auf <https://github.com/new> ein Repository anlegen, z. B. `duso-express`, auf **Public**.
2. **uploading an existing file** anklicken und alles **aus** diesem Ordner reinziehen, auch die Ordner `fonts` und `katalog`. Dann **Commit changes**.
3. **Settings → Pages**: Branch `main`, Ordner `/ (root)`, **Save**.
4. Nach etwa einer Minute ist der Shop da: `https://DEIN-GITHUB-NAME.github.io/duso-express/`

### 4. Shop eröffnen
Öffne den Link **selbst als Erstes, bevor du ihn verschickst**, und leg dein Owner-Passwort fest. Wer das zuerst macht, ist Owner. Danach lädt der Shop alle Items ein.

## Bedienung
- **Einloggen:** Mit dem Username und dem eigenen Passwort (groß und klein ist egal, nur beim Owner nicht). Danach bleibt man eingeloggt, bis man sich ausloggt.
- **Freunde reinlassen:** Unter *Leute* Username und eigenes Passwort eintragen. Oder die Person klickt auf *Konto erstellen*, denkt sich selbst ein Passwort aus und schreibt, warum sie rein will. Du kannst unter *Leute* mit ihr schreiben und sie reinlassen oder ablehnen. Danach ist der Chat weg.
- **Passwörter nachsehen:** Unter *Leute* auf *Passwörter zeigen*. Das kann nur der Owner. Sie stehen lesbar in deiner Datenbank, also vergib keine, die jemand auch woanders benutzt. Dein Owner-Passwort ist nirgends lesbar.
- **Preise:** Unter *Sortiment* einfach die Zahl ändern. Gelber Strich heißt: Den Preis hast du noch nicht geprüft.
- **Team:** Kümmert sich um Bestellungen und Chat. Wenn du bei der Person den Haken setzt, darf sie auch Preise und Items ändern.
- **Kicken und sperren:** Unter *Leute*. Die Person fliegt sofort raus.
- **Shop öffnen und schließen:** Ganz oben unter *Leute*.
- **Updates:** Geänderte Dateien auf GitHub neu hochladen, nach etwa einer Minute sind sie online. Hat sich `schema.sql` geändert, diese nochmal im SQL Editor ausführen. Deine Daten bleiben erhalten.
- **Ausloggen:** Oben rechts auf deinen Namen klicken.

## Gut zu wissen
- Supabase pausiert kostenlose Projekte, wenn etwa eine Woche keiner da war. Im Supabase-Dashboard weckst du es wieder auf.
- Owner-Passwort vergessen? Im SQL Editor ausführen (vorher `NEUES-PASSWORT` ersetzen):
  `update shop.members set pass = extensions.crypt('NEUES-PASSWORT', extensions.gen_salt('bf', 8)) where is_owner;`
- Item-Bilder lädt jeder Browser direkt von Modrinth und mcasset.cloud. In diesem Repo liegen keine Texturen von Mojang. Einzige Ausnahme bei den Mods: `katalog/wasserraeder.zip` mit Bildern aus "Compressed Water Wheels" von Blucanillo (MIT-Lizenz, liegt in der ZIP). Alex's Delight und Stone Baked Pizza zeigen Bilder von ähnlichen Items. Bei Create Aeronautics dauert es beim ersten Mal länger (etwa 25 MB).
- Spielerköpfe kommen von minotar.net (Ersatz: mineskin.eu). Dafür wird der Username dorthin geschickt.
- Musik und Sounds erzeugt der Browser selbst. Nur die Grillen (wenn der Shop zu ist) sind eine echte Aufnahme: `grillen.mp3`, "Night Ambience w/ Crickets" von clif_creates (https://freesound.org/s/253664, CC0).
- Schriften: Pixelify Sans und Barlow (SIL Open Font License).

Kein offizielles Minecraft-Produkt. Nicht von Mojang oder Microsoft genehmigt oder mit ihnen verbunden.
