# Custom Integration Translator

Ergänze die Übersetzungen deiner HACS-Integrationen direkt in Home Assistant. Du siehst Quelltext und vorhandene Übersetzung nebeneinander und entscheidest für jede Phrase, ob DeepL oder Google Übersetzer sie bearbeiten soll.

[English](README.md)

## Einrichten

1. Verwende Home Assistant ab Version 2023.7.0. Installiere zuerst [DeepL Translator](https://github.com/seb5594/hass-deepl_translator-integration), [Google Translator](https://github.com/seb5594/hass-google_translator-integration) oder beide und richte dort ein Konto ein. Google Translator bietet ein Web-Backend und ein Google-Cloud-Backend. DeepL unterstützt API-Schlüssel und OAuth.
2. Suche in HACS (Home Assistant 2026.10 und älter) oder unter **Einstellungen → Marketplace** (2026.11 und neuer) nach **Custom Integration Translator**, lade die Integration herunter und starte Home Assistant neu. Findet die Suche sie nicht, füge `https://github.com/seb5594/hass-custom_integrations_translator-integration` am selben Ort zuerst als benutzerdefiniertes Repository hinzu (Kategorie **Integration**). Für die manuelle Installation kopiere `custom_components/custom_integration_translator` in den gleichnamigen Pfad unter deinem Home-Assistant-Konfigurationsordner und starte neu.
3. Mit eingerichtetem **DeepL Translator ab 1.0.0b4** oder **Google Translator** erscheint nach der HACS-/Marketplace-Installation oder einem Neustart unter **Einstellungen → Geräte & Dienste** eine **Entdeckt**-Kachel. Bestätige die Einrichtung und wähle je Dienst ein Konto. Alternativ öffne **Integration hinzufügen → Custom Integration Translator**. Du kannst den Vorschlag mit Home Assistants **Ignorieren** dauerhaft ausblenden. Mit älteren DeepL-Versionen ist die manuelle Einrichtung weiterhin möglich. Die Kachel erscheint in der Integrationsübersicht; das zugehörige Gerät wird erst nach der Einrichtung angelegt.
4. Drücke als Administrator auf dem zugehörigen Gerät **Übersetzungen öffnen**. Alternativ verwende die Aktion `custom_integration_translator.open_workspace` oder öffne in deiner Instanz `/custom-integration-translator`. Aufrufe aus Automationen ohne Benutzerkontext erzeugen eine Benachrichtigung mit Link. Nach der ersten Einrichtung hilft bei einem bereits geöffneten Browser ein Neuladen.

## Eine Übersetzung ergänzen

Die Ansicht wählt die Systemsprache vor. Angeboten werden Sprachschlüssel, die sowohl Home Assistant als auch der gewählte Dienst unterstützen. Abweichende Schreibweisen von Google werden zugeordnet (zum Beispiel `he` zu `iw`, `zh-Hans` zu `zh-CN`). Unter **Konfigurieren → Sprache und Sidebar** kannst du die Voreinstellung ändern, geschützte Begriffe hinterlegen und die optionale Sidebar-Verknüpfung einschalten.

**Beispiel:** Eine Integration enthält zwölf englische Texte, aber nur neun deutsche. Öffne ihren Eintrag. Die drei fehlenden Texte sind bereits markiert. Prüfe die Vorschau, trage bei Bedarf Produktnamen ein und drücke **Auswahl übersetzen (3)**. Der Translator ergänzt die ausgewählten Schlüssel in `translations/de.json`. Andere Texte und zusätzliche Schlüssel der Zielversion bleiben erhalten.

- Die Übersicht hat eine Suchleiste für Friendly Name und Domain. Sie gruppiert nach Übersetzungsstatus: Integrationen mit nur wenigen fehlenden Phrasen stehen ganz oben und werden nach der kleinsten Restmenge sortiert. Danach folgen Integrationen ohne Zielübersetzung, Prüfeinträge und vollständige Integrationen. Schalte **Verstecke übersetzte Integrationen** aus, um vollständige Übersetzungen zu prüfen oder zurückzusetzen.
- Als Quelle dient bevorzugt `translations/en.json`, danach `strings.json` oder eine andere vorhandene Sprachdatei. Die Ansicht zeigt die verwendete Quellsprache. Selbst erzeugte Fassungen werden bei der Quellwahl übersprungen.
- Mit **Alle auswählen** kannst du eine vollständige Neuübersetzung anstoßen. **Auswahl aufheben** ermöglicht die Auswahl einzelner Texte. Bereits maschinell übersetzte Phrasen sind gekennzeichnet.
- Gib geschützte Wörter oder Produktnamen mit exakter Schreibweise ein, eines pro Zeile. Marken und Platzhalter wie `{name}` werden vor dem Versand maskiert. Verändert der Dienst eine Markierung, wird der gesamte Auftrag verworfen. Für die gesendeten Texte gelten die Konditionen des gewählten Dienstes.
- Starte Home Assistant nach dem Speichern neu und lade den Browser neu, damit auch bereits zwischengespeicherte Übersetzungen aktualisiert werden.

## Übersetzungsdienste

DeepL und Google Translator lassen sich nebeneinander nutzen:

- **Automatisch gefunden.** Ein Dienst, der nach dem Translator eingerichtet wird, erscheint im Arbeitsbereich, ohne dass hier etwas geändert werden muss. Bei mehreren Konten eines Dienstes wählst du eines unter **Konfigurieren → Übersetzungsdienste**.
- **Pro Übersetzung wählbar.** Sind mehrere Dienste eingerichtet, gibt es im Arbeitsbereich eine Auswahl **Übersetzungsdienst**, und die Sprachliste folgt dem gewählten Dienst. Der bevorzugte Dienst, ebenfalls unter **Konfigurieren → Übersetzungsdienste**, ist vorausgewählt.
- **Optionale Übernahme.** *Bei Fehlern einen anderen Dienst übernehmen lassen* lässt den nächsten Dienst übersetzen, wenn der gewählte es nicht kann, etwa weil sein Kontingent aufgebraucht ist oder er die Sprache nicht anbietet. Standardmäßig ist sie aus, damit Texte nur an einen Dienst gehen, den du gewählt hast; die Meldung nennt den Dienst, der übersetzt hat.

Die Dienste selbst lassen sich in der `configuration.yaml` einrichten (`deepl_translator:` und `google_translator:`), siehe deren Projekte.

## Neue Integrationen und Reparaturen

Nach Installationen, Updates und Deinstallationen über HACS oder den Marketplace reagiert der Translator auf deren Dispatcher-Signale. Auch das Laden einer Custom Integration und eine Änderung der Systemsprache lösen eine Prüfung aus. Ereignisse innerhalb von zehn Sekunden werden gebündelt.

Zusätzlich prüft der Translator beim Start und standardmäßig einmal pro Woche (168 Stunden) `custom_components`. Fehlt eine unterstützte Zielsprache, führt eine persistente Benachrichtigung unmittelbar zur passenden Phrasenliste. Existiert die Sprachdatei bereits, fehlen aber Schlüssel aus der Quellfassung, erscheint unter **Einstellungen → System → Reparaturen** ein Eintrag mit Anzahl und Link. Unter **Konfigurieren → Automatische Prüfungen → Zusätzlicher Kontrolllauf** sind 0 bis 168 Stunden einstellbar. 0 deaktiviert den periodischen Kontrolllauf. Bereits ausdrücklich gespeicherte Intervalle bleiben erhalten. Manuell kopierte Dateien werden spätestens beim nächsten Kontrolllauf oder Neustart erfasst.

Die Prüfung allein schreibt keine Sprachdateien und beauftragt keine Übersetzung.


Unter **Konfigurieren → Automatische Prüfungen** schaltest du mit dem Hauptschalter sämtliche Hintergrundprüfungen aus oder steuerst Startprüfung, HACS, Marketplace, das Laden von Custom Integrations und Änderungen der Systemsprache einzeln. Das Intervall von 0 bis 168 Stunden steht auf derselben Seite. Unter **Konfigurieren → Hinweise** lassen sich Benachrichtigungen für fehlende Sprachdateien und Reparatureinträge für fehlende Phrasen getrennt abschalten. Beim Speichern verschwinden vorhandene Übersetzungshinweise der abgeschalteten Art; Wiederherstellungsdialoge bleiben verfügbar. Manuelle Auswahl, Übersetzung und Wiederherstellung funktionieren weiterhin. Die Schalter sind standardmäßig eingeschaltet und behalten andere Einstellungen bei. In DeepL Translator ab 1.0.0b4 steuert **Konfigurieren → Custom Integration Translator entdecken** den anfänglichen Einrichtungsvorschlag pro DeepL-Konto. Schalte die Funktion bei allen Konten aus, um Vorschläge vollständig zu unterbinden.

## Original wiederherstellen oder Änderungen behalten

Vor dem ersten Eingriff sichert der Translator den exakten Inhalt einer vorhandenen Sprachdatei, zum Beispiel als `de.json.bak`. Eine zweite Kopie und der Bearbeitungsstand liegen unter `.storage/custom_integration_translator/`, außerhalb des von HACS aktualisierten Komponentenordners. Auch nach einer Wiederherstellung und einem weiteren Update bleibt die erste Entwicklerfassung dort zum Download erhalten. Nimm dieses Verzeichnis in deine Home-Assistant-Sicherungen auf.

**Original wiederherstellen** bringt die ursprünglichen Bytes zurück. Gab es ursprünglich keine Datei, erscheint **Erzeugte Datei löschen**. Erkennt der Translator inzwischen andere Dateiinhalte, sperrt er weitere Übersetzungen. Bei gesichertem Original kannst du es herunterladen oder ausdrücklich wiederherstellen. Bei dieser gezielten Wiederherstellung sichert er die zwischenzeitlich geänderte Datei zusätzlich als `de.json.<SHA256>.bak`. Ein fremdes Backup wird nie ersetzt.

Unter **Konfigurieren → Translator deaktivieren** kannst du vor der Deaktivierung alle verwalteten Änderungen zurücknehmen. Standardmäßig behältst du sie. Verwendest du direkt den nativen Deaktivieren- oder Entfernen-Befehl von Home Assistant, bleiben die Dateien ebenfalls erhalten. Solange Änderungen vorliegen, bietet anschließend ein Reparaturdialog dieselbe Entscheidung an. Triff diese Entscheidung, bevor du die Programmdateien des Translators über HACS deinstallierst. Bei einem Dateikonflikt stoppt die automatische Bereinigung und benennt die betroffene Datei.

## Kompatibilität

Unterstützt Home Assistant Core ab 2023.7. Die seit Core 2023.7 verfügbaren Service-Antworten werden für die DeepL-Anbindung benötigt. Die gemeinsame `hass-workflows`-Matrix prüft historische Core-Versionen und die aktuelle stabile Version. Ältere Installationen verwenden passende Oberflächen-, Konfigurations- und Ereignis-APIs. HACS-Ereignisse funktionieren mit installiertem HACS; Marketplace-Ereignisse gelten nur für Core-Versionen mit Marketplace. Verwende für die Oberfläche einen aktuellen Browser. Die automatische Erkennung auf älteren Core-Versionen benötigt DeepL Translator ab 1.0.0b4 und Custom Integration Translator ab 2026.11.05.4.

## Entwicklung

Die Versionsnummer folgt `YYYY.MM.DD[.BUILD]`: der erste Build eines Tages hat kein Suffix, weitere zählen `.1`, `.2`, … Die DeepL-Anbindung in `provider.py` nutzt die HA-Aktionen `deepl_translator.get_languages` und `deepl_translator.translate_text`. Dateiverwaltung, Reparaturen und Oberfläche sind davon getrennt. Weitere Anbieter können dieselben Operationen für Sprachliste und Phrasenübersetzung implementieren.

[MIT License](LICENSE)
