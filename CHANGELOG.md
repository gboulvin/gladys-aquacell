# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.2.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

## [1.2.0] - 2026-12-13

## [1.1.0] - 2026-12-10

### Added

- First version of the AquaCell integration, created from the Gladys JavaScript template.
- AquaCell and Harvey cloud account login (email and password, Cognito SRP, no extra dependency) and automatic discovery of every softener.
- Per softener: salt level and autonomy of each tank, remaining autonomy, WiFi quality and i-Lid battery, read with one shared cloud request.
- Scene triggers `low_salt`, `lid_removed` and `softener_offline`, fired once per change, and the `refresh_softeners` scene action.
- `salt_status` dashboard widget and a "Test the connection" button.
- Documentation and manifest texts in English, French, German and Spanish; cover image.

### Changed

- Checked `@gladysassistant/integration-sdk`: `0.16.1` is already the latest release.

### Removed

- The template's demo devices (weather station, plug, light, switch, motion sensor, camera), its Open-Meteo example, and their manifest entries, tests and documentation.

[Unreleased]: https://github.com/gboulvin/gladys-aquacell/compare/v1.2.1...HEAD
[1.2.1]: https://github.com/gboulvin/gladys-aquacell/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/gboulvin/gladys-aquacell/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/gboulvin/gladys-aquacell/releases/tag/v1.1.0
