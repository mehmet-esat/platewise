# Platewise

**English** · [Türkçe](README.tr.md)

A personal nutrition and activity journal. It works offline, as a web application in the browser and as an Android application. There is no account, and entries stay in the device's own database. The interface is in Turkish, where the application is called **Tabak**.

## Features

- **Food journal.** Search a local food database, scan a barcode, add foods from your own labels, and save recipes.
- **Daily targets.** Energy, water and activity, based on published equations or set by hand.
- **Body and progress.** Weight and other measurements, with charts.
- **Activity.** Exercises and everyday activity.
- **Backup.** Export and import as JSON, with a check of the file and an automatic snapshot before restoring. CSV export is available for other programs.
- **Light and dark themes.**

There is no automatic sync between devices. To move data, export a backup and import it on the other device.

## How values are handled

- A missing value is never counted as zero. Totals show how many entries lack a value.
- Energy estimates are not an upper limit. The application does not create weight goals or calorie deficits.
- Every entry keeps a copy of the nutrition values from the moment it was added.
- USDA values are references. Open Food Facts is community data and can differ from the current package. Your own label entries come first.

Energy targets use the [DRI equations](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/dietary-reference-intakes/tables/equations-estimate-energy-requirement.html) from the age of five. The result is an average for people with a similar profile and is not medical advice. It is not suitable for pregnancy, breastfeeding or special medical needs.

## Requirements

- Node.js and npm
- For Android: JDK 21 and Android SDK 36, with `JAVA_HOME` and `ANDROID_HOME` set

## Getting started

```powershell
git clone https://github.com/mehmet-esat/platewise.git
cd platewise
npm ci
npm run dev
```

The development server opens at `http://localhost:5180`.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type check and production build in `dist/` |
| `npm test` | Unit tests |
| `npm run typecheck` | Type check only |
| `npm run e2e` | End-to-end tests with Playwright. Run a build first |
| `npm run android:debug` | Builds a debug APK, on Windows |
| `npm run data:update` | Rebuilds the food packages |

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. Install updates with the same signature. Removing the application deletes its data.

## Food data

| Source | Content |
| --- | --- |
| USDA FoodData Central | Foundation Foods, SR Legacy and FNDDS |
| Open Food Facts | Products sold in Türkiye |

The packages are in `public/data/`. Sources and licences are listed in [docs/sources.md](docs/sources.md), and the quality report is in [docs/data-quality.md](docs/data-quality.md).

## Privacy

Entries are stored in IndexedDB on the device. During a live search, the product barcode is sent to Open Food Facts. Backup files are not encrypted and contain label photos, so keep them in a place you trust.

## Built with

TypeScript, React 19, Vite, Tailwind CSS, Dexie, Zustand, Recharts and Capacitor. Tests use Vitest, Testing Library, fast-check and Playwright.

## Status

Progress and known problems are recorded in [PROGRESS.md](PROGRESS.md), in Turkish.
