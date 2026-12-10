# AquaCell

Culligan-AquaCell-Enthärter: Salzstand, Restreichweite und Warnungen.

## Installation

1. Öffnen Sie in Gladys **Integrationen** und dann den Store für externe Integrationen.
2. Suchen Sie **AquaCell** und klicken Sie auf **Installieren**.
3. Warten Sie, bis der Container gestartet ist: Die Integration erscheint in der Liste.

## Konfiguration

Öffnen Sie den Tab **Konfiguration** und tragen Sie ein:

- **E-Mail** und **Passwort**: die Ihrer AquaCell-App (der Enthärter muss seinen i-Lid haben und in der App eingerichtet sein). Das Passwort wird von Gladys gespeichert und nie protokolliert.
- **Marke**: AquaCell (Standard) oder Harvey, je nach verwendeter App.
- **Aktualisierungsintervall**: wie oft die Cloud gelesen wird (standardmäßig 15 Minuten; die Enthärter melden sich mehrmals täglich).
- **Schwelle für wenig Salz**: die Restreichweite in Tagen, unter der der Auslöser _Salz geht zur Neige_ feuert (standardmäßig 14).

Speichern Sie und klicken Sie auf **Verbindung testen**: Die Integration nennt die Zahl der gefundenen Enthärter.

## Verwendung

Öffnen Sie **Erkennung** und starten Sie eine Suche: Jeder Enthärter des Kontos wird angeboten. Jedes Gerät liefert Salzstand und Reichweite des linken und rechten Behälters, die Restreichweite, die WLAN-Qualität (hoch = 100, mittel = 60, niedrig = 30) und die Batterie des i-Lid. Alle Geräte werden mit einer einzigen Cloud-Anfrage im gewählten Intervall gelesen. Die Integration nutzt nur die AquaCell-Cloud (Internet nötig) und funktioniert in jedem Land, in dem die AquaCell-App funktioniert.

## Szenen und Dashboards

**Auslöser**: _Salz geht zur Neige_ (Reichweite unter der Schwelle), _i-Lid entfernt_ und _Enthärter offline_ (seit 48 Stunden keine Meldung). Jeder feuert einmal pro Änderung, mit Name des Enthärters, Restreichweite und Salzständen als Variablen, und lässt sich nach Enthärter filtern.

**Aktion**: _Enthärter aktualisieren_ liest die Cloud sofort und liefert die Zahl der Enthärter und die niedrigste Reichweite.

**Widget**: _Salzstatus_ zeigt zwei Live-Anzeigen und pro Enthärter eine farbige Zeile (grün, orange unter dem Doppelten der Schwelle, rot unter der Schwelle) mit Aktualisieren-Schaltfläche.

## Hilfe

Eine Frage oder ein Problem? Fragen Sie im [Gladys-Community-Forum](https://community.gladysassistant.com) oder eröffnen Sie ein Issue im [GitHub-Repository](https://github.com/gboulvin/gladys-aquacell/issues).
