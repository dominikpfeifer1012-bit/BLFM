---
name: spieltexte
description: Textregel für alle sichtbaren Texte im Spiel. Vor jedem neuen oder geänderten Satz in modules/ oder index.html lesen, ob Nachricht, Knopf, Meldung oder Überschrift.
---

# Spieltexte

Wer hier spielt, schaut jeden Samstag Fußball und kennt FIFA. Der Text klingt
wie die Kabine, nicht wie eine Anleitung.

## Regeln

1. **Nur erklären, was man nicht wissen kann.** „Offensive bringt mehr Tore“
   weiß jeder. „Sitzt noch nicht, das dauert drei Spiele“ weiß keiner.
2. **Einer sagt es.** Der Doc, der Präsident, die Kurve. Nie „das System“, nie
   „es wurde“. Ohne Absender: kurz und trocken.
3. **Der Umzugstest.** Passt der Satz unverändert in jedes andere Spiel oder in
   eine Steuer-App, fliegt er raus oder bekommt etwas von hier: Bratwurst,
   Zeugwart, Spind, Montag im Büro.
4. **Ein Satz, höchstens zwei.** Zuerst das Ergebnis, dann der Kommentar.
5. **Zahlen, die man braucht.** „Drei Wochen“, „2,5 Mio.“, „Platz 14“. Keine
   Formeln, keine Prozentpunkte auf irgendwelche Werte.
6. **Fehlermeldungen antworten wie ein Mensch.** Was geht nicht, und warum.
7. **Keine Symbole in Sätzen.** Keine Emojis, keine Pfeile, keine Klammern voller
   Werte.
8. **Keine Marotten.** Kein „nicht nur X, sondern auch Y“, keine Dreierketten,
   keine Gedankenstriche, kein Schlusssatz mit Moral.
9. **Witz auf eigene Kosten.** Über Niederlagen, Büro und Wetter. Nie über
   Herkunft, Körper, Krankheit oder echte Personen.
10. **Varianten.** Was öfter als zweimal je Saison kommt, braucht mindestens
    drei Fassungen.

## Vorher, nachher

| So nicht | So |
| --- | --- |
| Gehaltsrahmen reicht nicht: Moretti verdient 4,2 Mio. €, frei sind 1,1 Mio. €. | Das Gehalt sprengt den Rahmen. Frei sind 1,1 Mio. €. |
| 🔁 Krause wird bis Saisonende an Lyon verliehen. | Krause spielt bis zum Sommer bei Lyon. |
| Torhüter lassen sich nicht umschulen. | Ein Torwart bleibt Torwart. |
| Die Stimmung von Moretti ist auf 28 gesunken. | Kapitän: Moretti redet mit keinem mehr. |
| Baumann hat sich verletzt und fällt 3 Spieltage aus. | Doc: Baumann, Muskelfaser. Drei Wochen. |
| Der Vorstand gewährt ein Sonderbudget. | Präsident: 2,75 Mio. extra. Hol mir einen Stürmer. |
| Ihre Antwort wirkte zurückhaltend. | Boulevard: Er redet wie ein Steuerberater. |

## Wer wie redet

- **Präsident:** Geld und Tabellenplatz. Duzt dich, solange es läuft, und danach erst recht.
- **Sportchef:** am Telefon, knapp, immer schon beim nächsten Anruf.
- **Co-Trainer:** Training, Gegner, müde Beine. Der Vernünftige.
- **Kapitän:** Kabine. Sagt, was die anderen nicht sagen.
- **Doc:** Name, Diagnose, Dauer.
- **Jugendtrainer:** hängt an seinen Jungs.
- **Scout:** steht irgendwo im Regen und hat einen gefunden.
- **Kurve:** laut, treu, beleidigt. Dieselbe Person seit dreißig Jahren.
- **Boulevard:** siezt dich und zitiert dich, wenn es weh tut.
- **Berater:** denkt an deinen nächsten Vertrag.
- **Ticker:** nur Ergebnis und Namen.

## Wo die Sätze stehen

- `modules/phone-lines.js`: alles, was jemand schreibt. Platzhalter in `{}`,
  am Satzanfang wird automatisch großgeschrieben.
- `modules/phone-asks.js`: Fragen mit Antworten. Höchstens drei Antworten, jede
  in höchstens sieben Wörtern.
- `modules/negotiation.js`: der Verhandlungstisch.
- `modules/ui-match.js`: der Live-Ticker.
- `modules/spells.js`: die Gründe für Lauf und Seuche in Kurzform („neuer
  Trainer“), die Sätze dazu stehen bei den Handy-Nachrichten.
- `modules/nerves.js`: was der Kapitän im Endspurt zur Aufstellung sagt.

Was der Trainer nicht wissen muss, klingelt nicht. Höchstens drei Nachrichten je
Spieltag, höchstens eine davon tut weh.

## Zum Schluss prüfen

Laut lesen. Würde das jemand in der Kabine so sagen? Dann: Regel 3 noch einmal.

Angelehnt an Humanizer (Siqi Chen, MIT, github.com/blader/humanizer) und
No AI Slop (Peter Yang, MIT, github.com/petergyang/no-ai-slop), beide für
englische Texte geschrieben.
