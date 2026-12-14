# Verortung (Offline-Web-App)

Pläne (PDF/Bild) hochladen, Pins setzen, Fotos verorten – für iPad und iPhone, funktioniert ohne Internet.

- App: https://thheims.github.io/verortung-mobil/
- Daten (Pläne, Pins, Fotos) liegen ausschließlich lokal auf dem Gerät (IndexedDB), nicht in diesem Repository.
- Austausch zwischen Geräten: Projekt exportieren (ZIP) → AirDrop → auf dem anderen Gerät importieren.
- Installation: In Safari öffnen → Teilen → „Zum Home-Bildschirm“ und immer von dort starten.

## Verteilungsnetz (Unterordner `netz/`)

Offline-Fassung der Verteilungsnetz-App: https://thheims.github.io/verortung-mobil/netz/
- Enthält nur die App, keine Projektdaten. Daten kommen als Offline-Paket (ZIP) aus der Online-App und liegen nur auf dem Gerät.
- Änderungen (Status Stromkreise/MG, Zonen) als JSON exportieren und in der Online-App über ⋯ → „iPhone-Änderungen einlesen“ zurückspielen.
