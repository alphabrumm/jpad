# JPad – Java-Programmieren am iPad

JPad ist eine touchfreundliche Oberfläche für die [Online-IDE](https://www.online-ide.de) von Martin Pabst.
Programmiersprache, Compiler und Interpreter stammen unverändert aus der Online-IDE; neu sind Editor,
Bedienung und Gestaltung.

## Was JPad anders macht

- **Touch-Editor (CodeMirror 6)** mit nativer Textauswahl, Lupe und Hardware-Tastatur-Unterstützung.
- **Hilfsleiste über der Bildschirmtastatur** mit `{ } ( ) ; = " " .` usw., Tab, Cursortasten,
  Haltepunkt und Info zur Stelle am Cursor.
- **Vervollständigung, Fehleranzeige und Parameterhilfe** direkt aus den Sprachdiensten der Online-IDE.
- **Schritt für Schritt**: Der Knopf „Schritt“ führt das Programm Zeile für Zeile aus; die aktuelle Zeile
  ist gelb markiert, die Ansicht „Variablen“ zeigt alle Werte (geänderte Werte blinken kurz auf).
- **Diagramm**: Klassenansicht (UML-Klassenkarten mit Attributen, Methoden, Vererbung, Interfaces, Assoziationen mit
  Rollennamen und Kardinalitäten) und Objektansicht zur Laufzeit (Objektkarten mit Attributwerten und Verweisen).
  Karten lassen sich verschieben; ein Tipp auf eine Klasse springt in den Code.
- **Color Handbuch** im Menü: alle 149 Farben der Klasse `Color` mit Farbmuster, Suche (auch „rot“, „grün“ …) und Sortierung nach Farbton.
- **Class Handbuch** im Menü: durchsuchbare Klassenreferenz der Online-IDE mit Syntax-Hervorhebung.
- **Sprite Bibliothek** im Menü: alle eingebauten Sprites mit Nummern; ein Tipp kopiert den passenden `new Sprite(…)`-Code.
- **Eigene Sprites** im Menü: Bilder aus Fotos/Dateien werden zu einem Spritesheet im Format der Online-IDE gepackt
  und sind im Code als `SpriteLibrary.<Name>` verfügbar. Sie gehören zum Projekt und stehen in der Projektdatei
  (`spritesheetBase64`), auch Online-IDE-Projekte mit eigenen Sprites lassen sich öffnen.
- **Lernpfade** im Menü („Lernpfad einbetten“): Eine HTML-Seite oder ein ZIP (index.html mit Unterordnern wie `img/`)
  wird ins Projekt eingebettet; Bilder werden dabei als data-URIs ins HTML geschrieben. Der Lernpfad reist in der
  Projektdatei mit (Feld `lernpfadHtml`, die Online-IDE ignoriert es) und erscheint als erster Reiter der
  Seitenleiste. Projekte ohne Lernpfad zeigen den Reiter nicht. Der Lernpfad läuft in einem abgeschotteten iframe
  (kein Zugriff auf JPad); sein localStorage (z. B. Fortschritt) wird per postMessage je Projekt in JPad gespeichert.
- **Lernpfad-Editor PathFinder** (Menü → „Lernpfad-Editor (PathFinder)“): öffnet `editor/index.html?in=jpad` im
  Lernpfad-Bereich. PathFinder liegt als Git-Submodul unter `vendor/pathfinder` (`git submodule update --init`; neuer
  Stand: `git -C vendor/pathfinder pull origin main` und committen); `postbuild.mjs` kopiert ihn nach `dist-jpad/pathfinder/`.
  JPad-Baustein in `public/editor/jpad-plugin.js`: **Programmier-Aufgabe** (nach jedem Programmlauf prüft der Lernpfad
  die Ausgabe – „enthält“ oder „genau gleich“ – und optional Pflicht-Code wie `for`); Code-Bausteine bekommen
  „In JPad übernehmen“ (Klasse als eigene Datei, gleichnamige Datei auf Nachfrage ersetzen). Export „für JPad“ bzw.
  „In dieses JPad-Projekt übernehmen“ macht daraus den Lernpfad des Projekts; im normalen Browser Selbstkontrolle.
- **Hinweis beim Stift** (Lehrkraft): Vor dem Öffnen des Editors erklärt ein Fenster, dass Änderungen nur die eigene
  Kopie im Projekt betreffen, nicht den Online-Lernpfad hinter dem JCode; weitergeben über ⋯ → Export → „für JPad“
  („Nicht mehr anzeigen“ merkt `jpad.lpEditNoticeOff`). Dort gibt es **„Als JPad-Projekt exportieren“**
  (PathFinder-Hook `host.exportProject`): JSON-Projektdatei `JPad-<Titel>.json` mit dem bearbeiteten Lernpfad und dem
  Code des Projekts (Meldung `jpad-export-project` an JPad).
- **Lernpfad-Schnittstelle** (postMessage an `parent`): `{type:"jpad", action:"hello"}` → `jpad-hello`;
  `action:"code", code` (in JPad übernehmen); `action:"script", req` → `{type:"jpad-script", req, name, text, files}`.
  Nach jedem Programmlauf meldet JPad `{type:"jpad-executed", output, error, files}` (Ausgabe selbst mitgeschrieben).
  Nur für den Editor: `pf-editor-ready` (→ `pf-open` mit dem PathFinder-Dokument, bei älteren Lernpfaden mit
  `<section class="station">` stattdessen mit `html` – PathFinder übernimmt sie im Originaldesign), `pf-editor-close`,
  `jpad-set-lernpfad`.
- **Java Cheat Sheet** (`public/hilfe/CheatSheet-Java.html`): Glühbirne → Hinweis zum langen Drücken mit buntem, blinkendem
  Knopf „» Cheat Sheet «“ → großes Fenster mit dem Blatt (passt sich selbst ein; Lupen öffnen verschiebbare Fenster mit Beispielen
  und Links zu den Lernpfad-Stationen). Im Prüfungsmodus gibt es weder Glühbirne noch Cheat Sheet noch Hinweise durch langes Drücken.
- **Prüfungsmodus `?pfapp`** (für Probe/PathFinder, Aufgabenart „JPad“ in Prüfungen): Nur eingebettet (iframe). JPad nutzt ein
  verstecktes Arbeitsprojekt (Quelle „pfapp“, nie in der Projektliste, nie das aktuelle Projekt außerhalb der Prüfung), blendet
  Projekte, Datei öffnen/sichern, JCode, Lernpfade und eigene Sprites aus, ebenso Glühbirne, Cheat Sheet und Hinweise durch langes Drücken
  (Bausteine und ihre Dialoge bleiben). Protokoll „pf-app“ v1 (postMessage):
  JPad → `{type:"pf-app", action:"ready", app:"jpad", v:1}` (jede Sekunde bis `load`); Prüfung → `load {task, title, files, readonly}`
  (Dateien ersetzen den Inhalt; `info.html` = Aufgabenstellung → Reiter „Aufgabe“ statt „Lernpfad“); JPad → `state {task, files, run?:{output, error}}` nach Änderungen (0,7 s gebündelt, Sicherheitsnetz
  alle 3 s) und nach jedem Programmlauf, nur an die Herkunft der `load`-Meldung; Prüfung → `flush {req}` (sofort `state` mit req),
  `stop` (Programm anhalten). `readonly`: ausführen ja, melden nein (Lehrkraft bei der Korrektur). Code: `App.ts`, Abschnitt
  „Prüfungsmodus“; Gegenstück: PathFinder `core/pfapp.js`, Anleitung `vendor/pathfinder/docs/APP-AUFGABEN.md`.
- **Platz im Rahmen:** Mit `?pfapp` setzt `App.ts` die Klasse `html.is-pfapp`: kein Abstand zur Statusleiste (`--sa-top: 0`), Kopfzeile
  46 statt 60 px, kein Titel und kein „wird automatisch gespeichert“ (steht in der Leiste von probe); nur Sperr- und Ansehen-Hinweise
  bleiben. Abstand oben im CSS deshalb immer mit `var(--sa-top)`, nie direkt mit `env(safe-area-inset-top)`.
- **Unterricht `?pfapp=unterricht`** (Probe, Modul Unterricht): wie der Prüfungsmodus (verstecktes Arbeitsprojekt, keine Projektliste,
  Probe hält den Stand), aber mit Lernpfad, Glühbirne und Cheat Sheet. `ready` trägt `unterricht:1`. Zusätzliche Felder in `load`:
  `jcode` (JPad lädt das Projekt hinter dem JCode selbst: Startcode, Lernpfad, eigene Sprites) bzw. `project` (Projektdatei im Format der
  Online-IDE, `projectKey` zum Zwischenspeichern); mitgeschickte `files` gehen vor dem Startcode. `observe:true` = Live-Ansicht der
  Lehrkraft: Editor gesperrt (`TouchEditor.setLocked`), keine `state`-Meldungen; neue Stände kommen als `{action:"files", task, files}` und
  ersetzen nur die geänderten Stellen. Fortschritt des Lernpfads je Einheit (`jpad.lernpfad.pf.<task>`).
  Fortschritt im Lernpfad: `state` trägt im Unterricht `progress` ({ pct, solved, total, mins, st } wie PathFinders progSummary) – JPad
  rechnet ihn selbst aus dem gespeicherten Stand des Lernpfads (`updateLpProgress`, gilt auch für ältere Lernpfade); probe zeigt ihn als Leiste.
  Weitere Meldungen im Unterricht: `{action:"readonly", task, on, text}` sperrt bzw. entsperrt den Editor (Lehrkraft übernimmt den Code;
  `text` steht unter dem Projektnamen; vor dem Sperren geht noch ein `state` hinaus), `{action:"comments", task, list:[{id,file,line,text,snip}]}`
  = Kommentare der Lehrkraft (blinkender grüner Kreis in der Haltepunkt-Spalte, antippen zeigt den Text; oben unter „Achtung“; `snip` =
  Zeilentext zum Wiederfinden verschobener Zeilen; auch als `comments` in `load`), `{action:"cursor", req}` → `{action:"cursor", req, file,
  line, text}` (Zeile für einen neuen Kommentar). `load.lockText`: schon beim Laden gesperrt.
- **Lernumgebung bauen `?pfapp=autor`** (Probe, „JPad-Lernumgebung“): wie Unterricht, aber Lehrkraft-Modus (gelber Stift, Menü
  „Lernpfad-Editor“). `load.lernpfadDoc` (PathFinder-Dokument, z. B. von der KI) öffnet sofort den Lernpfad-Editor damit. `state` trägt
  zusätzlich `lernpfadHtml` und `lernpfadTitle`, sobald sich der Lernpfad ändert (Editor „Fertig“). `flush` holt bei offenem Editor erst
  dessen Stand (`pf-build` an den Editor → `jpad-set-lernpfad` mit `keepOpen`), der Editor bleibt offen.
- **PathFinder-Kopien der Lernpfade** (`learn/…/Lernpfad-*-PathFinder.html`, `learn/10/JPad-*-PathFinder.json`): sehen
  genauso aus wie die Originale, enthalten aber das PathFinder-Dokument und lassen sich mit dem gelben Stift bearbeiten
  (Texte, Aufgaben, Quizfragen, Code; Labore und Animationen bleiben HTML). Die Originale bleiben unverändert.
- **„Die Herde“ – Arrays** (`learn/10/JPad-Arrays-Herde.json`, JCode U67CU): erster Lernpfad, der von Grund auf in
  PathFinder gebaut ist (normales PathFinder-Design, alle Bausteine nativ bearbeitbar). Schäfer Ulf aus dem
  Schaf-Konstruktor führt `Schaf[] herde` ein: Stall-Analogie, Index ab 0 (Abstand vom Tor), zählende Wiederholung mit
  `while` und `Integer` (keine for-Schleife, keine Basisdatentypen), `herde.length`, Bonus rückwärts. Station „Den Stall bauen“
  führt Schritt für Schritt (mit Screenshots) durch den Baustein „Variable“ (Datentyp Schaf, Häkchen Array, herde, 5);
  danach erklären „Platz schaffen“, „Gezählt wird ab 0“ und „Schafe ziehen ein“ das Konzept mit den Animationen. Der Stall
  hat von Anfang an 5 Plätze (Lotte und Bernd ziehen später in die freien Plätze 3 und 4). Code-Beispiele ohne Übernehmen-Knopf.
  Sieben Animationen als HTML-Bausteine (nur SVG + CSS, keine Skripte; eine zum Antippen über Radio-Knöpfe).
- **„In JPad übernehmen“** (Code-Baustein bzw. Startcode aus dem Lernpfad): neue Klasse → neuer Reiter mit dem
  Klassennamen (gibt es ihn schon: Rückfrage „ersetzen?“); Teil des Hauptprogramms → unten im Reiter „Hauptprogramm“
  angehängt, mit zwei Leerzeilen Abstand. Steht der Code dort schon, wird nichts doppelt eingefügt.
- **Lernpfad per Link**: `jpad.pandapy.de/?lernpfad=<Adresse>` (HTML, ZIP oder Projektdatei) bzw. `?projekt=<Adresse>`
  (Projektdatei, auch kombinierbar). Die Adresse darf relativ zu JPad sein (z. B. `?lernpfad=lernpfade/schaf.json`).
  Beim ersten Aufruf entsteht ein neues Projekt; derselbe Link öffnet später dieses Projekt mit dem Stand des Schülers.
  Fremde Server müssen das Laden erlauben (CORS, z. B. GitHub Pages); sonst wird eine HTML-Seite direkt von ihrer
  Adresse angezeigt (nur online). Projekte mit Lernpfad starten mit dem Lernpfad in der Ansicht (Breite wie zuletzt gezogen).
- **Umbenennen** (Stift links neben Rückgängig): Variable, Methode oder Klasse aus einer Liste wählen (sortiert nach
  Variablen, Methoden, Klassen, jeweils alphabetisch) und überall im Projekt umbenennen. Nutzt die Verwendungsstellen
  des Compilers (`src/jpad/Refactor.ts`); heißt eine Datei wie die umbenannte Klasse, wird sie mit umbenannt.
- **Erster Start**: Willkommen-Fenster (browserbasierte, touchfreundliche Baustein-IDE mit integrierbaren Lernpfaden)
  und automatisch der Demo-Lernpfad „Bello lernt Java“ (gemerkt in `jpadblox.welcomed`; wer schon Projekte hat, sieht es nicht).
- **Menü**: Projekte (Neu/Öffnen/Sichern · Demo laden, Lernpfad einbetten/entfernen · Projektliste mit Duplizieren
  und Löschen), Grafik (Eigene Sprites, Sprite Bibliothek), Darstellung, Ausführungstempo, Nachschlagen.
- **Demo laden** im Menü: legt jedes Mal ein neues Projekt mit frischer Kopie vom Server an und öffnet den Lernpfad `public/learn/demo/Lernpfad-Bello.html` („Bello lernt Java“: Oberfläche, Glühbirne,
  Datentypen, Klasse Hund mit Bausteinen, Methode mit if–else, Objekt, Schritt, Haltepunkt, Objektdiagramm) wie einen
  Lernpfad-Link. Die Bilder in `public/learn/demo/img` sind Screenshots von JPadBlox und werden beim Laden eingebettet.
- **Autovervollständigung geordnet** (`src/jpad/CompletionOrder.ts`): ohne Punkt zuerst eigene Variablen, eigene
  Methoden, eigene Klassen, Grundtypen (String, Integer, Double, Boolean, Character) und print/println; alles Übrige
  hinter der Klappzeile „Weitere Vorschläge“. Nach einem Punkt erst Attribute, dann Methoden der Klasse selbst,
  Geerbtes hinter „Geerbte Symbole“. „insert constructor“ wird nie angeboten.
- **Baustein „Variable“**: Bei Grundtypen gibt es ein Feld „Wert, der zugewiesen wird“ (leer = nur Deklaration;
  Text bekommt Anführungszeichen, 12,5 wird zu 12.5), bei anderen Datentypen die Auswahl „Verfügbare Konstruktoren“
  (eigene Klasse ohne Konstruktor: nur der Standardkonstruktor) und das Häkchen „nur Deklaration“. Über den Knöpfen
  steht die Vorschau der Anweisung mit Syntaxfarben; Konstruktorparameter werden als Platzhalter eingefügt.
  Unter dem Datentyp die Häkchen „Array anlegen“ und „nur Deklaration“ (beide zusammen: `Typ[] name;`).
- **Baustein „public?“** (ersetzt public und private): 1× tippen `public`, 2× `private`, 3× Sichtbarkeit entfernen
  (zählt als Mehrfachtipp, wenn innerhalb von 2 s in derselben Zeile getippt wird). Unten erscheint dezent
  „2× tippen: private · 3× tippen: –“.
- **Baustein „{get,set}“** (ersetzt Getter und Setter): Tabelle Attribut | get | set; vorhandene Methoden stehen als
  „vorhanden“ da, Tippen auf die Spaltenüberschrift wählt die ganze Spalte.
- **Baustein „if“** (ersetzt if und if – else): Dialog mit Bedingung, beliebig vielen else-if-Zweigen (+ else if / ×)
  und Häkchen else; rechts daneben die Vorschau mit Syntaxfarben. Leere Bedingungen werden Eingabestellen im Editor,
  markierte Zeilen landen im if-Rumpf. Die Bedingungsfelder sind kleine Editoren mit derselben Code Completion
  wie im Editor (ConditionField.ts): ohne Punkt die an der Cursorstelle sichtbaren Namen, nach dem Punkt die Elemente
  des Typs davor – der Typ wird selbst aus der Symboltabelle bestimmt (name., this.x., Hund., a.getB()., feld[i]., "x".).
  Solange der Dialog offen ist, schreibt die Hilfsleiste in das zuletzt benutzte Bedingungsfeld (liegt dann über dem
  Dialog, nur Zeichen; ohne ; { } Zeilen-/Haltepunkt-/Info-Knöpfe). < > && || == % setzen dort je ein Leerzeichen davor und danach. „else if“, „else“ und „for-each“ stehen jetzt unter „Mehr…“.
- **Baustein „new“** auf einer Zeile wie `Hund bello;` entfernt das Semikolon und ergänzt `= new Hund();`.
- **Umbenennen** wählt das Symbol am Cursor bzw. in der Markierung gleich vor.
- **Dialoge** (ab 700 px Breite) lassen sich an der Griffleiste oder Überschrift verschieben. Sie erscheinen
  immer waagrecht mittig über dem Editorbereich (nicht über dem ganzen Fenster), im oberen Drittel (Abstand oben etwa 10 % der Fensterhöhe, bei sehr hohen Dialogen weniger),
  und höchstens so breit wie der Editor.
- **Mehrfach tippen in der Hilfsleiste** (wie bei „public?“, innerhalb von 2 s, ohne Zwischenschritt): `( )`, `{ }`, `[ ]`
  1× beide Klammern, 2× nur die öffnende, 3× nur die schließende; `" "` 2× nur ein Anführungszeichen; `==` 2× nur ein `=`.
  Ein Hinweis unten zeigt, was der nächste Tipp macht (`MULTI_TAP` in `KeyBar.ts`).
- **Taste „=“ direkt hinter `<`, `>`, `!` oder `=`** zieht zum Operator zusammen: `b<|` → `b <= |`, `a = |;` → `a == |;`.
- **Markier-Modus und „//“**: Aus- und Einkommentieren der markierten Zeilen übernimmt der Baustein „// Kommentar“ (pulsiert
  mit). Den Knopf „//“ in der Hilfsleiste gibt es nur noch ohne sichtbare Bausteinleiste (Handy, Editor auf voller Breite).
- **Taste „+“** setzt genau ein Leerzeichen davor und eines danach (`a|` → `a + |`).
- **Taste „=“** der Hilfsleiste setzt am Zeilenende gleich den Strichpunkt dahinter (` = |;`).
- **Enter** vor `)`, `]`, `}` oder `;` springt hinter alle direkt folgenden Klammern/Strichpunkte und beginnt eine neue
  Zeile (Ausnahme `{|}`); vor einem schließenden `"` bzw. `'` springt es nur dahinter.
- **Baustein-Dialoge** sind kompakt (420 px, kleinere Knöpfe). Die Skizzen bei Klasse, Methode und Konstruktor sind
  standardmäßig eingeklappt; eingeblendet stehen sie auf etwa 75 % verkleinert rechts neben dem Dialog.
- **Haltepunkte**: Knopf in der Hilfsleiste (oder Tippen auf die Zeilennummer). Das Programm hält vor der Zeile an
  und kann dann Schritt für Schritt weiterlaufen.
- **Kein Mouse-over nötig**: alle Funktionen sind per Tippen erreichbar.
- **Hilfe per langem Drücken**: Wer eine halbe Sekunde den Finger auf einen Button legt, sieht, was er bewirkt
  (der Button wird dabei nicht ausgelöst). Zeichen und Operatoren der Hilfsleiste, Schritt und Haltepunkt bekommen
  eine ausführliche Hilfe mit Beispielen und „Achtung“-Hinweisen auf typische Denkfehler (Texte in `TipHelp.ts`). Die Glühbirne rechts neben dem Trennstrich der Kopfzeile weist darauf hin (auf dem iPhone ausgeblendet).
- **Ansicht „Achtung“** (früher „Probleme“): Fehler im Code und Kommentare der Lehrkraft.
- **Breite der Ansicht frei ziehen** (Querformat): Griff (senkrechter Strich) in der Lücke zwischen Editor und Ansicht, wie
  Split View am iPad. Gemerkt als Anteil der Fensterbreite, getrennt für Projekte mit Lernpfad (`jpadblox.sideW.lp`,
  Standard: so breit wie der Editor) und ohne (`jpadblox.sideW`, Standard 20 %); mindestens 240 px, Editor mindestens 300 px.
  Doppeltippen auf den Griff = Standardbreite. Beim Ziehen nehmen Lernpfad-iframe und Ausgabe keine Berührungen an.
  In der Kopfzeile der Ansicht bleibt nur „volle Fensterbreite“ (dort „Verkleinern“); die feste Stufe „breit“ (infoWide) entfällt.
- **Zwei Layouts**: nebeneinander (iPad quer, Laptop) oder mit Reitern Code/Ausgabe/Achtung (Handy, iPad hoch). Im iPad-Hochformat stehen die Bausteine in der Ansicht „Code“ links neben dem Editor.
- **Spaltenanordnung für Rechtshänder (Standard)**: Ansicht (Lernpfad, Ausgabe, Variablen, Diagramm, Achtung) links,
  Editor in der Mitte, Bausteinleiste am rechten Rand (auch im iPad-Hochformat rechts neben dem Editor). Umsetzung rein per
  CSS (`data-mirror="true"` → `.jp-main { direction: rtl }`), alle Breiten-Modi bleiben gleich; Zuklapp-Pfeile zeigen nach rechts.
  **Lefty** (Menü → Darstellung, Schalter mit Infotext „Gespiegelt für Bedienung mit links“, gemerkt in `jpadblox.lefty`): die frühere Anordnung – Bausteine links,
  Ansicht rechts. Hilfsleiste (iPad/Laptop, nicht Handy): im Rechtshänder-Layout Cursor-, Zeilen- und Markier-Knöpfe rechts
  außen, Haltepunkt/Info/Tastatur links; bei „Lefty“ umgekehrt (wie bisher). Stand vor dem Umbau: Zweig `backup-2026-12-10-vor-lefty` (Code) und `webspace-build-backup-2026-12-10`
  (fertiges Webspace-ZIP).
- **Hell, Dunkel oder automatisch** nach Systemeinstellung.
- **Themes** über den Knopf rechts neben der Glühbirne: Standard → Flach (Einhorn-Symbol; weiß und blau, feine Linien,
  spitze Ecken; folgt Hell/Dunkel: dunkel mit Navy-Hintergrund, weißen Rändern und Hacker-Schriftfarben) → Hacker (schwarz, Neon-Grün) → Standard. Beide nutzen Chakra Petch und Share Tech Mono (Google Fonts,
  offline Ersatzschriften). Das Symbol zeigt, was als Nächstes kommt; die Wahl wird gemerkt (`jpadblox.skin`).
- **Ohne Login, ohne Server**: Projekte werden automatisch im Browser gespeichert und lassen sich als
  Datei sichern und öffnen (iPad: Teilen-Menü → „In Dateien sichern“, AirDrop, Teams, mebis …).
  Das Dateiformat ist das der Online-IDE, Projekte lassen sich also in beide Richtungen austauschen.
- **Offline nutzbar**, wenn JPad auf dem Home-Bildschirm installiert wird (Teilen → „Zum Home-Bildschirm“).
  Das schützt zugleich die lokal gespeicherten Projekte davor, dass Safari sie nach längerer Nichtnutzung löscht.

## Aufbau

| Datei | Aufgabe |
|---|---|
| `jpad.html`, `vite.config-jpad.ts` | Einstieg und Build |
| `src/jpad/JPadMain.ts` | erbt von `MainEmbedded`; Compiler, Interpreter, Ausgabe und Autospeichern der Online-IDE |
| `src/jpad/TouchEditor.ts` | CodeMirror-Editor, synchron mit den (unsichtbaren) Monaco-Modellen |
| `src/jpad/LanguageBridge.ts` | ruft die Monaco-Provider der Online-IDE auf (Vervollständigung, Hover, Signaturen, Formatieren) |
| `src/jpad/App.ts` | Oberfläche: Kopfzeile, Dateireiter, Ausgabe, Achtung (Fehler), Menü |
| `src/jpad/TouchTips.ts`, `TipHelp.ts` | Hilfe beim langen Drücken auf Buttons, Hinweis der Glühbirne |
| `src/jpad/Diagram.ts` | Klassen- und Objektdiagramm |
| `src/jpad/ProjectStore.ts` | Projektliste, Import/Export, eigene Spritesheets, eingebettete Lernpfade |
| `src/jpad/Lernpfad.ts` | Lernpfad aus HTML oder ZIP einlesen (Bilder als data-URIs einbetten) |
| `src/jpad/UserSprites.ts` | „Eigene Sprites“: Bilder einlesen, Spritesheet packen/entpacken, Oberfläche |
| `src/jpad/jpad.css` | Gestaltung, Hell/Dunkel |

Der Code der Online-IDE (`src/compiler`, `src/client`) bleibt unverändert. Updates von Martin Pabst
lassen sich deshalb per „Sync fork“ übernehmen.

## Bauen

```
npm install
npm run build-jpad
```

Das Ergebnis liegt in `dist-jpad/` und kann auf jeden Webspace mit HTTPS hochgeladen werden
(eine `.htaccess` für Apache liegt bei). Bei jedem Push auf `main` baut GitHub Actions JPad automatisch,
veröffentlicht es auf GitHub Pages und stellt den Ordner als Artefakt „j-pad-webspace“ zum Download bereit.

### Veröffentlichen auf jpad.pandapy.de

1. Push auf `main` → GitHub Pages (alphabrumm.github.io/jpad) zum Testen.
2. Testen.
3. Erst danach ein Tag `live-JJJJ-MM-TT-n` auf den getesteten Commit setzen und pushen. Der Workflow
   `jpad-webspace.yml` holt das unveränderte Paket aus dem Pages-Lauf dieses Commits und überträgt es per
   FTP(S) auf den Webspace (nur geänderte Dateien). Benötigt die Secrets `FTP_SERVER`, `FTP_USERNAME`,
   `FTP_PASSWORD`, `FTP_DIR`. Ein Push auf `main` allein ändert am Webspace nichts.

## Lizenz

GNU GPL v3, wie die Online-IDE.

- **Kompakte Ansicht** (Knopf „Kopfzeilen zuklappen“, gelb wie ▶, mittig zwischen Glühbirne und Theme-Knopf; wird gemerkt):
  Kopfzeile 26 statt 60 px, alle Knöpfe und der Projekttitel als Striche (▶ gelb, Stopp rot, Schritt blau),
  Dateireiter als Striche (aktiver in Akzentfarbe, Fehler rot umrandet), „+“ und Vergrößern ausgeblendet,
  Kopf „Bausteine“ ausgeblendet, Umschalter der rechten Ansicht als Striche. Alle Striche bleiben antippbar.
  Auf dem 11-Zoll-iPad (1194 × 834) wird der Editor ca. 10 % höher, die Bausteinleiste ca. 13 %.
- **Kompakte Bausteinleiste**: Im zugeklappten Modus zeigt die senkrechte Bausteinleiste statt der Namen Kurzzeichen
  (Symbole für Klasse, Attribut, Konstruktor, extends, while, return; sonst kurze Code-Zeichen wie m(), g/s, ±, x=, ›↵),
  Gruppenüberschriften als farbige Striche. Breite der Leiste 118 → 64 px (11-Zoll-iPad), Name bleibt Tooltip/aria-label.
- **JCodes** (Menü „Projekt über JCode öffnen“): 5 Zeichen aus 23456789ABCDEFGHJKLMNPQRSTUVWXYZ, berechnet aus dem Pfad
  unter learn/ (z. B. „10/JPad-Schafkonstruktor.json“ → LPANT; FNV-1a 32 Bit, untere 25 Bit). Auflösen über
  learn/jcode.php (durchsucht learn/9 … learn/13 nach .json/.zip/.html), ohne PHP über learn/jcodes.json.
  learn/jcode.php ohne Parameter zeigt der Lehrkraft alle Codes mit Links (doppelte Codes rot).
  Geöffnet wird wie ?lernpfad=learn/…: beim ersten Mal neues Projekt, danach das eigene Projekt mit Stand.
  Der Vollbild-Knopf wurde wieder entfernt (Safari verlässt das Vollbild, sobald die Tastatur erscheint).
- **Hochformat mit Tastatur** (iPad): Die Ansichtsleiste Code/Lernpfad/Ausgabe/… bleibt über der Hilfsleiste sichtbar,
  flacher (42 px, Symbol und Text nebeneinander). Auf dem Handy wird sie beim Tippen weiter ausgeblendet.
- **Theme-Knopf auf schmalen Bildschirmen** (Handy oder < 520 px Breite): oben im Menü links neben dem Schließen-Knopf
  statt in der Kopfzeile.
- **Bausteinleiste in drei Breiten** (auch ohne Kompaktmodus): normal → (Vergrößern) breit → (Verkleinern) ganz schmal
  mit Kurzzeichen; oben steht dann ein gelber Doppelpfeil (Stil wie ▶ des Themes) zurück zur normalen Breite. Gemerkt.
- **Pink-Hacker-Theme** (nach Hacker, vor Standard): wie Hacker, alles Grüne pink (#FF2EC4); Ablauf-Bausteine und
  Schlüsselwörter dafür grün (#00FF9C).
- **Tastatur bleibt offen beim Ansichtswechsel** (Reiter-Layout, z. B. iPad hochkant): Wechselt man bei offener
  Bildschirmtastatur von Code zu Lernpfad/Ausgabe/…, wird der Editor nur unsichtbar „geparkt“ (behält den Fokus,
  nimmt solange keine Eingaben an, data-kbhold). Die Ansicht endet über der Tastatur, zurück im Code geht es an derselben
  Stelle weiter. Die untere Navigation nimmt dem Editor beim Antippen den Fokus nicht mehr.
- **Bausteinleiste nur noch normal ↔ zugeklappt**: Im Kopf „Bausteine“ ein gelber Pfeil « (zuklappen, nur Symbole),
  zugeklappt oben ein gelber Pfeil » (aufklappen). Geht auch im Hochformat. Die ganz breite Leiste ist abgeschaltet
  (Code bleibt, Schalter BLOCKS_WIDE_ENABLED in App.ts).
- **Variablen-Dialog** 20 % breiter (504 statt 420 px), damit „String“ im Datentyp-Feld ganz zu sehen ist.
- **Kurzzeichen auch aufgeklappt**: In der aufgeklappten Bausteinleiste steht das Kurzzeichen links neben dem Namen
  (linksbündig, feste Spalte 26 px); die Leiste ist dadurch 147 statt 119 px breit.
- Aufgeklappt steht rechts neben dem Kurzzeichen bei `//` „Kommentar“, bei if, new und for „…“ (nur Anzeige per CSS,
  Name des Knopfs und Hilfsleiste unverändert).
- **Strichpunkt** (Tastatur oder Hilfsleiste, TouchEditor.smartSemicolon): kommt ans Ende der Zeile (vor einen
  //-Kommentar; steht dort schon einer, kein zweiter), danach Cursor in die nächste Zeile (leere nächste Zeile wird
  benutzt, sonst neue eingerückte Zeile). Auch mitten in Text: println("Hallo|") → println("Hallo");⏎.
  Normaler Strichpunkt nur im for-Kopf, in Kommentaren, in leeren Zeilen und bei Markierung.
- **Hilfsleiste auf dem iPhone**: Nur der Umschalter Bausteine/Zeichen bleibt links fest; Cursor-, Zeilen-, Haltepunkt-,
  Info- und Tastatur-Knopf scrollen mit (am Anfang bzw. Ende der Reihe). iPad unverändert.
- **Themes im Menü** (Darstellung, über der Schriftgröße; auch auf dem iPhone): Standard, Flach, Hacker, Pink, Hund,
  Schaf als Knöpfe nebeneinander (waagrecht scrollbar). Der Theme-Knopf in der Kopfzeile ist entfallen.
  Alle Themes folgen Hell/Dunkel/System: Hacker und Pink hell = weißer Hintergrund mit den Hacker-Farben
  (auf Weiß etwas kräftiger). Hund = Farbwelt von „Bello lernt Java“, Schaf = Farbwelt von „Der Schaf-Konstruktor“
  (Himmelsverlauf als Hintergrund, Atkinson Hyperlegible, Pixelify Sans für Projektname und Überschriften).
- Theme-Auswahl: Reihenfolge Standard, Hund, Schaf, Flach, Hacker, Pink; nur Vorschaufelder ohne Titel (Name als
  Tooltip); Flach, Hacker und Pink mit dem Hacker-Symbol auf Weiß (blau, grün, pink). Hund und Schaf: Himmelsverlauf
  auch im Editor.
- **Schalter „Tiny“** (18.12.2026, Menü „Darstellung“ unter den Themes, `jpadblox.tiny`, `html[data-tiny]`): gilt für **jedes** Theme –
  Farben und Schriften des Themes, aber Kopfzeile 36, Dateireiter und Bausteine 28, Hilfsleiste 40 px hoch, schmale Fugen. Ohne eigene
  Wahl an auf Touch-Geräten mit kurzer Bildschirmseite unter 1000 px (alle iPads außer 13″, iPhones). Menü und Dialoge bleiben normal
  groß, die Editor-Schrift stellt man weiter im Menü ein. Früher ein eigenes Theme „Tiny“: wer es gewählt hatte, bekommt Standard mit
  Schalter an. CSS am Ende von `jpad.css`; Höhe der Hilfsleiste immer über `--keybar-h`, Home-Balken über `--sa-home`.
- **Farbige Blöcke** (18.12.2026, `src/jpad/BlockBackground.ts`): Hinter jedem Block `{ … }` liegt im Editor ein abgerundetes Rechteck,
  verschachtelt ineinander. Farben je Tiefe reihum aus den Gruppenfarben der Bausteine (`--g`: Klassen, Daten, Ablauf), passen also zu
  jedem Theme. Eigene Ebene hinter dem Text (Textauswahl am iPad unberührt). Klammern in Texten/Kommentaren und Array-Werte zählen nicht;
  fehlt die schließende Klammer, fehlt das Rechteck. Schalter im Menü → Darstellung, Standard an (`jpadblox.blockBg`).
- **Markier-Modus** (Knopf links neben „Zeile einfügen“): Knopf blinkt, Cursor blinkt schneller, die Cursorzeile ist
  Startzeile und pulsiert. Tippen auf eine andere Zeile (oder ←/→) markiert den ganzen Block dazwischen (pulsiert).
  In der Hilfsleiste bleiben nur ← →, Markieren, Zeile einfügen/löschen und neu „Ausschneiden“ und „Einfügen“
  (ganze Zeilen vor der Cursorzeile). Nach Ausschneiden/Einfügen wird formatiert und der Modus endet; nochmal auf den
  Knopf tippen beendet ihn ebenfalls. Zwischenablage über navigator.clipboard, sonst interner Speicher.
- Theme-Auswahl: Vorschaufelder ohne Hintergrund (nur das farbige Symbol).
- Markier-Modus, Ablauf geändert: Nach „Ausschneiden“ bleibt der Modus an (Knopf blinkt weiter, Ausschneiden ist
  ausgeblendet). Man tippt die Einfügestelle an (diese Zeile pulsiert), erst „Einfügen“ setzt den Block dort ein
  (vor der angetippten Zeile), formatiert und beendet den Modus.
- Markier-Modus robuster: Start-/Endzeile und Einfügezeile werden selbst gemerkt (wandern bei Änderungen mit) statt aus
  der Editor-Auswahl gelesen – iOS klappt die Auswahl sonst z. B. nach dem Einfügen aus einer anderen App zusammen
  (dann wurde nur eine Zeile ausgeschnitten). Maßgeblich sind nur Antippen (pointerup) und ← → (eine Zeile hoch/runter);
  jede andere Auswahländerung wird zurückgesetzt. Eingefügt wird immer als ganze Zeilen vor der Ziel-/ersten markierten
  Zeile (Text ohne Zeilenumbruch am Ende bekommt einen).
- Markier-Modus ohne Betriebssystem-Auswahl: Die markierten Zeilen pulsieren nur (keine Griffe, kein iOS-Menü), der
  Cursor bleibt ein einfacher Cursor. „Zeile löschen“ löscht im Modus alle markierten Zeilen.
- **Markier-Modus neu geschrieben** (TouchEditor, Abschnitt „Markier-Modus“): Phase „select“ – Startzeile = Cursorzeile,
  Antippen (pointerup) bzw. ← → legt die Endzeile fest, nur Pulsieren, keine echte Auswahl. „Ausschneiden“ legt die
  Zeilen in einen eigenen Speicher (nicht die Zwischenablage), Phase „cut“: nichts pulsiert, Editor normal (Cursor,
  Zeile einfügen/löschen, andere Reiter), Knopf blinkt weiter. „Einfügen“ setzt den Block an der Cursorstelle ein
  (in eine leere Zeile hinein, sonst davor), formatiert, Modus aus.
- Markier-Modus: Solange der Block festgelegt wird, zeigen ← → Pfeile hoch/runter (Endzeile verschieben); nach dem
  Ausschneiden wieder ← →.
- **Hilfsleiste iPad hochkant**: Haltepunkt, Info und Tastatur-Knopf scrollen mit den Zeichen mit (stehen am Ende der
  Reihe); links bleiben Cursor-, Markier- und Zeilen-Knöpfe fest. iPad quer unverändert.
- **Markier-Modus: Kopieren und Spalten markieren**: Neben der Schere ein Kopieren-Knopf (wie Ausschneiden, nur ohne
  Löschen; danach Einfügestelle antippen und einfügen). Rechts vom Trennstrich ein Kippschalter „Zeilen | Spalten“,
  der bei jedem Start des Modus auf „Zeilen“ steht. Spaltenmodus (Block-Auswahl wie Strg-V in vim): Ecke = Cursor,
  Antippen setzt die Gegenecke, Ziehen mit dem Finger zieht ein neues Rechteck auf (Editor scrollt dabei nicht),
  ← → verschieben die Ecke spaltenweise, ↑ ↓ (nur im Spaltenmodus sichtbar) zeilenweise. Das Rechteck ist eine eigene,
  pulsierende Ebene (auch über kurzen/leeren Zeilen). „Zeile löschen“ löscht nur das Rechteck. Einfügen eines
  Spaltenblocks ab der Cursorspalte in die folgenden Zeilen (kurze Zeilen mit Leerzeichen aufgefüllt, fehlende Zeilen
  angehängt), ohne anschließendes Formatieren.
- Umschalter „Zeilen | Spalten“ als Segment-Schalter im Stil der Tasten (Mulde, gewähltes Feld erhaben; Flat/Hacker/Pink:
  farbig umrandet), mit Symbolen; auf dem iPhone nur Symbole.
- Scroll-Fehler behoben: Nach einem Wischen im Editor (Tastatur zu) holte eine verzögerte „Cursor sichtbar machen“-Korrektur
  (gedacht für den Tipp, der die Tastatur öffnet) den Cursor zurück – der Editor sprang am Ende des Schwungs nach oben.
  Jetzt nur nach einem Tipp ohne Wischen und nur mit Fokus im Editor.
- Dateireiter behalten den Editor-Fokus: Ein Tipp auf einen anderen Reiter schließt die Bildschirmtastatur nicht mehr
  (pointerdown/mousedown ohne Fokuswechsel, echter Tipp wird bei touchend selbst ausgelöst; Wischen scrollt weiterhin).
- Lernpfade liegen im Repo und damit im Webspace-Paket: Demo unter `learn/demo/Lernpfad-Bello.html` (vorher `demo/index.html`),
  Lernpfade des Schuljahrs unter `learn/10/` (JPad-*.json mit eingebettetem Lernpfad und Lernpfad-*.html).
  postbuild erzeugt daraus `learn/jcodes.json` (JCodes ohne PHP); `.htaccess`: Dateien in learn/ mit Cache-Control no-cache.
- Keine Schrift-Ligaturen in Code (Editor, Dialoge, Lernpfade): `<=` bleibt `<=` statt ≤.
- Demo zusätzlich als `learn/demo/Lernpfad-Bello.zip` (HTML + Bilder); Lernpfade in learn/10 als HTML und als JPad-JSON.
- Vogelflug-Lernpfad: Hinweis auf extends („Ein Vogel IST EIN Sprite“) und super (kommt später) vor dem Code der Klasse Vogel, kurz auch als Kommentar im Code.
- Vogelflug: Station 9 „Ein Viereck am Himmel“ (nur Hinweise zu rotate/forward, Screenshot, Selbstkontrolle), Station 10 „Speichern und
  abgeben“ (ByCS Drive, Code aller Dateien → Lernplattform, Tempo zurück), versteckte Bonus-Station 11 (erscheint erst nach Haken bei 10).
- **Lehrkraft-Modus** `?lehrkraft`: Beim Start eine scrollbare Liste aller Lernpfade/Projekte unter learn/ (aus `learn/index.json`,
  das postbuild mit Titel, Art und JCode erzeugt) – je Eintrag JCode, kopierbarer Link und „Öffnen“ (frische Kopie, `&neu=1`).
  Gilt für den Tab (sessionStorage `jpad.lehrkraft`): Menüeintrag „Lehrkraft: alle Lernpfade“ und der JCode des geöffneten Projekts
  fett neben dem Projektnamen (ProjectInfo.jcode, beim Öffnen per Link aus learn/<Klasse>/… berechnet). Schüler sehen davon nichts.
- Markier-Modus: Knopf „//“ rechts neben „Zeile löschen“ (nur beim Festlegen) kommentiert die markierten Zeilen aus bzw. wieder ein
  (gleiche Regel wie der Baustein „//“; im Spaltenmodus alle Zeilen, die das Rechteck berührt). Die Markierung bleibt bestehen.
- Vogelflug Station 3: Auftrag „Aufräumen und ein zweites Lied“ (Kommentare löschen, singen kopieren, Doppel-Fehler, alte Methode
  auskommentieren, ohne Lösung ausprobieren). Vogel.java ohne Kommentare am Zeilenende.
- Markier-Modus: Nach „Zeile löschen“ (markierte Zeilen bzw. Rechteck) und nach „//“ ist der Modus automatisch aus – wie nach dem Einfügen.
- **Markier-Modus „umschließen mit …“**: Beim Festlegen zeigt die Bausteinleiste nur Klasse, Methode, if, while (unter „Mehr…“: for,
  for-each, else, do – while); sie pulsieren leicht. Antippen übernimmt die markierten Zeilen als Auswahl (`selectMarkedLines`), beendet
  den Modus und umschließt sie: Vorlagen direkt (Cursor in der ersten Eingabestelle, z. B. Bedingung), if/Methode/Klasse über ihren Dialog
  mit Vorschau samt markierter Zeilen. Methode: Zeilen wandern in den Rumpf der neuen Methode (Ort wie sonst); Klasse: „hier einfügen“
  umschließt an Ort und Stelle, „als Datei“ verschiebt die Zeilen in die neue Datei. Esc auf der Tastatur beendet den Markier-Modus.
- Untere Ansichts-Leiste (Hochformat iPad/iPhone): Reihenfolge Lernpfad, Code, Ausgabe, …
- Hinweis „Dreh dein iPad hochkant“: Geht auf dem iPad im Querformat die Bildschirmtastatur auf (also keine echte Tastatur), erscheint
  einmal pro Sitzung ein Hinweis mit Animation (iPad dreht sich ins Hochformat). „Diesen Hinweis nicht mehr zeigen“ gilt 4 Wochen
  (localStorage `jpad.rotateHintOff`). Außerdem: alignBulb bricht nicht mehr ab, solange die Oberfläche noch nicht aufgebaut ist.
- Hinweis „hochkant“: breit und flach ganz oben (über der Bildschirmtastatur), kleinere Animation, Pfeilspitzen korrekt auf dem Drehkreis.
- **while-Baustein mit Dialog** „Wiederholung bauen“: Bedingung (mit Code Completion) oder Häkchen „Zählende Wiederholung“ mit „Wie oft?“
  und Name der Zählvariable → `Integer i = 0; while (i < n) { … i = i + 1; }`. Vorschau; umschließt markierte bzw. ausgewählte Zeilen.
- Konstruktor-Baustein „für Attributbelegung“ in Unterklassen (`class A extends B`): Parameter des größten Konstruktors der Oberklasse
  plus eigene Attribute, `super(…)` als erste Zeile, dann `this.x = x` (auch für Bibliotheksklassen wie Rectangle).
- Neuer Lernpfad learn/10: **Vererbung** („Dackel, Bernhardiner und ein Raumschiff“): extends, Überschreiben, super, Vogel-Rückblick,
  Raumschiff (act) und Knopf (Rectangle, onMouseDown), Abgabe, versteckte Bonus-Station. Vogelflug Station 5 nutzt den neuen while-Dialog.
- Lernpfade (Bello, Schafkonstruktor, Vogelflug, Vererbung): Quiz-Antworten werden bei jedem Laden gemischt (vorher stand die richtige meist vorn).
- Lehrkraft-Liste: zusammengehörige Dateien (JPad-X.json, Lernpfad-X.html/.zip) als Gruppe mit Titel und Abstand; Label „Projekt“ (hervorgehoben) bzw. „Lernpfad ohne Code“.
- Kartenformen in Lernpfaden: Klassenkarten spitze Ecken, Objektkarten stark abgerundet (Bello, Schaf, Vererbung).
- Umschließen (Klasse, Methode, if …) auch mit gewöhnlicher Maus-/Touch-Auswahl; public? wirkt auf alle ausgewählten Deklarationszeilen (Klassen nie private), auch im Markier-Modus sichtbar.
- Vorschlagsliste: nie breiter als der sichtbare Editor (hochkant mit Bausteinleiste), klappt nicht nach oben, Code scrollt hoch, wenn sie zur Hälfte verdeckt wäre; Vorschläge nach dem Punkt auch, wenn die Anweisung mitten im Code noch unvollständig ist (vogel.ro… in while).
- Touch: Beschreibung eines Vorschlags erst nach langem Drücken (450 ms) auf den Eintrag; kurzes Tippen übernimmt, Weitertippen schließt sie.
- **„Mission Raketenstart“ – Übung** (`learn/10/JPad-Raketenstart.json`, JCode VSDL2; `Lernpfad-Raketenstart.html`, JCode D53FV):
  45-Minuten-Wiederholung in PathFinder (Form Challenge) mit sehr wenig Hilfe: Datentypen, Klasse Rakete mit Attributen,
  Konstruktor mit this, Methode pruefen() mit if – else, Countdown mit while, fliegen() mit while und if, Bonus tanken(Integer).
  Sechs Programmier-Aufgaben prüft JPad automatisch; Musterlösungen für Schüler verborgen. Hilfe-Links stecken als Tipp 1 in jeder
  Programmier-Aufgabe (zählt im Nachweis), sonst als Klappbox; Links auf passende Stationen der PathFinder-Fassungen von Bello, Schaf-Konstruktor und Vogelflug (`…/Lernpfad-X-PathFinder.html#sN`, neues Fenster). Nachweis immer erstellbar (cert.need „immer“), zeigt den Stand.
- Nov. 2026: Die alten, nicht PathFinder-kompatiblen Lernpfade in learn/10 (JPad-/Lernpfad-Schafkonstruktor, -Vogelflug, -Vererbung)
  sind entfernt; es gelten die Fassungen „…-PathFinder“. Alte JCodes (z. B. LPANT) führen damit ins Leere. learn/demo/Lernpfad-Bello.html
  bleibt, weil JPad ihn als Demo öffnet. „Die Herde“: Nachweis immer erstellbar (cert.need „immer“).
- **„Sternenhimmel“ – Arrays, Alternative zur Herde** (`learn/10/JPad-Sternenhimmel.json`, `Lernpfad-Sternenhimmel.html`):
  aus dem früheren HTML-Lernpfad in PathFinder (PathFinder-Design, Palette „Nacht“, Hell/Dunkel wie das Gerät) umgebaut.
  Projekt enthält Hauptprogramm.java und Stern.java. Die Schubladen-Werkstatt (Schritt für Schritt) steckt als kleine Seite
  im HTML-Baustein (iframe srcdoc), weil HTML-Bausteine sonst keine Skripte ausführen.
- **„Challenge: Vererbung“ – Übung vor der Prüfung** (`learn/10/JPad-Vererbung-Challenge.json`, JCode P762E;
  `Lernpfad-Vererbung-Challenge.html`, JCode V4XA3): 30-Minuten-Challenge (PathFinder, Form Challenge, Palette „Wald“) im Tierpark:
  Startprojekt mit Klasse Tier (name, alter, vorstellen(), lautGeben()) und Bodo im Hauptprogramm. Aufwärm-Quiz und Zuordnen,
  dann fünf Programmier-Aufgaben, die aufeinander aufbauen: Pinguin extends Tier (fischProTag, fuettern()), lautGeben() überschreiben,
  Loewe mit if in lautGeben(), Konstruktoren mit super(…) in Tier, Pinguin und Loewe, ★ kniffelig: Kaiserpinguin extends Pinguin
  (super über zwei Stufen). JPad prüft Ausgabe und Pflicht-Code (je Programmlauf wird eine Aufgabe abgehakt); Tipps verlinken auf
  Stationen 4–8 von `Lernpfad-Vererbung-PathFinder.html`, Musterlösungen für Schüler verborgen, Nachweis immer erstellbar.
  In probe: Unterricht → JPad-Lernumgebung mit JCode P762E. Alle Zwischenstände der Musterlösung in JPad ausgeführt und geprüft.
- **„Piep & Co.“ – Vererbung mit Sprites** (`learn/10/JPad-Vogelschwarm.json`, JCode 9LZTD; `Lernpfad-Vogelschwarm.html`, JCode M9UBL):
  in probe gebaut (PathFinder-Text, Palette „Bonbon“), mit aktuellem PathFinder (b7c66f8) für JPad exportiert, Nachweis immer erstellbar.
  Vogelwärter Piep: Klasse Vogel extends Sprite (geerbte Methoden, super), zweiter Vogel lilo, Zickzackvogel überschreibt fliegen(),
  Polymorphie ohne Arrays (die Klasse kennt sie noch nicht): Variablen vom Typ Vogel zeigen auf Vogel- bzw. Zickzackvogel-Objekte
  (`Vogel d = new Zickzackvogel(…)`), Tier/Eule/Kueken-Quiz mit Tier-Variablen t1–t3 (Fassung vom 11.12.2026). Projekt startet mit leerem Hauptprogramm (Klasse und Startcode kommen
  aus dem Lernpfad). Vogelbild mit scale(5.0) (Bird ist winzig; im probe-Text stand 0.5).
- **„Schwarm-Werkstatt“ – Challenge dazu** (`learn/10/JPad-Schwarm-Werkstatt.json`, JCode LDKX5; `Lernpfad-Schwarm-Werkstatt.html`,
  JCode 2LA8U): Troedelvogel extends Vogel, dann ein gemischter Schwarm aus drei Vogel-Variablen (Vogel, Zickzackvogel,
  Troedelvogel) – ohne Arrays und ohne Random. Projekt enthält Vogel,
  Zickzackvogel und den Himmel im Hauptprogramm. Alle Start- und Lösungsstände beider Teile in JPad ausgeführt und geprüft.
- **„Noch mehr Vererbung: Weihnachten in Gefahr!“** (`learn/10/JPad-Vererbung-Weihnachten.json`, JCode 2E3GQ;
  `Lernpfad-Vererbung-Weihnachten.html`, JCode LN8HR): in probe gebaut (Unterricht, 45 min), unverändert aus dem probe-Export übernommen.
  Vier Adventsstationen (Grundlagen bis Experte) am Nordpol: Flugrentier extends Rentier, Futtersack (hat-ein), Referenzen auf
  gemeinsame Futtersäcke, Datenkapselung (auffuellen), Patenrentier. Projekt startet mit Hauptprogramm und Flugrentier-Gerüst.
- **PathFinder auf b7c66f8** (11.12.2026, vorher 3013b9d vom 27.11.): Lernpfad-Editor in JPad mit allen neuen Gestaltungsmöglichkeiten
  (Stations-Deko, Kopfbild als Hintergrund …); `public/editor/jpad-plugin.js` an PathFinders Kopie `core/pfjpad.js` angeglichen
  (Bildgröße bei Programmier-Aufgaben, Hilfe im KI-Prompt nur mit JPad). Beide Dateien gleich halten.
- **Nach einem Update nichts mehr „tot“** (Dez. 2026): Läuft noch eine ältere Seite (Home-Bildschirm-App lange offen), fehlen ihre
  nachgeladenen Teile (Sprite Bibliothek, Handbuch, Farben, JCode, Umbenennen, Lernpfad laden) auf dem Server – der FTP-Abgleich löscht
  alte Dateien. `App.chunk()` lädt dann einmal neu (Hinweis „JPad wurde aktualisiert …“); der Service Worker nimmt bei 404 die Fassung
  aus dem Zwischenspeicher, falls vorhanden.
- **„In JPad übernehmen“ übersetzt sofort neu** (Dez. 2026): vorher lief ▶ nach dem Übernehmen noch mit dem alten Stand (0 Schritte),
  bis man einmal im Editor tippte.

## Prüfungsfassung für Probe (probe.pandapy.de/jpad/)

In Prüfungen läuft JPad nicht unter jpad.pandapy.de, sondern als **Prüfungsfassung in einem Unterordner von Probe**. So muss
während der Prüfung nur die Probe-Domain frei sein, und die Projekte, die Schüler unter jpad.pandapy.de gespeichert haben,
sind dort nicht erreichbar (der Browser trennt den Speicher nach Domain).

- Bauen: `npm run build-jpad-pruefung` → `dist-jpad-pruefung/` (Vite mit `VITE_JPAD_PRUEFUNG=1`, postbuild mit `JPAD_PRUEFUNG=1`):
  ohne `learn/`, `hilfe/`, `editor/`, `pathfinder/`; mit `PRUEFUNG.txt` und `robots.txt`.
- Startsperre (`JPadStarter.ts`): Die Prüfungsfassung startet nur mit `?pfapp`, in einem Rahmen und nur, wenn die Seite
  drumherum von derselben Domain stammt (also Probe selbst). Direkt aufgerufen zeigt sie nur einen Hinweis.
- Ausspielen: `jpad-pages.yml` baut sie mit (Artefakt `j-pad-pruefung`), `jpad-webspace.yml` überträgt sie aus demselben
  getesteten Lauf nach `PROBE_FTP_DIR` (Secret: Probe-Ordner + `/jpad/`, mit Schrägstrich am Ende; optional eigener
  FTP-Zugang `PROBE_FTP_SERVER`, `PROBE_FTP_USERNAME`, `PROBE_FTP_PASSWORD`).
- Probe öffnet Programmier-Aufgaben standardmäßig unter `jpad/` (api.php, `APPS_DEFAULT`).
- Dasselbe Muster gilt für weitere Prüfungs-Apps (FlowPad, QPad, wEOS): eigener Unterordner von Probe.

