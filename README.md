# Céu · weather

[![CI](https://github.com/GuilhermeBSthyrmer/ceu-clima/actions/workflows/ci.yml/badge.svg)](https://github.com/GuilhermeBSthyrmer/ceu-clima/actions/workflows/ci.yml) [![CodeQL](https://github.com/GuilhermeBSthyrmer/ceu-clima/actions/workflows/codeql.yml/badge.svg)](https://github.com/GuilhermeBSthyrmer/ceu-clima/actions/workflows/codeql.yml)

Weather for any city: now, the next 24 hours and the next 7 days. The page background is **the colour of that city's sky at that moment**: midday blue, sunset orange, night, grey rain. In Portuguese.

**Live:** https://guilhermebsthyrmer.github.io/ceu-clima/

## Features

- **City search** with autocomplete from the Open-Meteo geocoding API, built as an accessible combobox (`aria-activedescendant`, arrow keys, Enter, Escape), debounced and with request cancellation.
- **Use my location** via the Geolocation API, with clear messages when permission is denied. The position is rounded to about 1 km and kept in memory only: it is never written to `localStorage` and cannot be saved as a city.
- **Sky gradient** computed from the sun's position (minutes from sunrise/sunset, with a golden-hour blend), cloud cover and weather code. Colours transition smoothly through registered CSS custom properties (`@property`), and text switches between light and dark based on the sky's luminance.
- **Sun arc** showing where the sun (or moon) is now, sunrise, sunset and hours of daylight.
- **Hour by hour**: temperature curve drawn in SVG over a scrollable strip, rain probability bars, day separators, and a one-line summary ("Rain likely from 1 pm tomorrow").
- **7 days**: min/max range bars on a shared weekly scale, coloured from cold to warm, with today's current temperature marked.
- **Details**: feels-like with an explanation, humidity, wind with a compass, rain, UV index with advice, cloud cover and pressure.
- **Rain and snow** drawn on a `<canvas>` with intensity from the weather code; paused when the tab is hidden and disabled for `prefers-reduced-motion`.
- **Saved cities** (up to six) with current temperatures fetched in a **single multi-location request**.
- °C/°F toggle, local time with timezone difference, **shareable URL** (`?lat=&lon=&nome=`), auto-refresh every 15 minutes, error state with retry.

## Technical notes

- Plain HTML, CSS and JavaScript. No build step, no dependencies, no API key.
- Strict Content Security Policy: scripts only from this site, network only to `api.open-meteo.com` and `geocoding-api.open-meteo.com`. Dynamic styles go through the CSSOM, never inline `style` attributes.
- Weather icons are an original SVG set coloured by CSS.
- Weather data by [Open-Meteo](https://open-meteo.com/) (CC BY 4.0).

## Tests

End-to-end tests with [Playwright](https://playwright.dev/), each scenario run on a desktop and a mobile viewport (Chromium). 8 scenarios with the Open-Meteo APIs mocked by fixtures: the default city, °C to °F, keyboard city search updating the shareable URL, an empty search, saved cities, device location rounded and never stored, the error and retry path, and the night sky.

Every push runs the suite on GitHub Actions, together with Lighthouse (accessibility and best practices must score 90 or more) and CodeQL security analysis. Dependabot keeps the dependencies up to date.

```bash
npm install
npx playwright install chromium
npm test
```

## Run locally

```bash
npm start   # http://localhost:4180
```

## Structure

```
index.html
css/style.css
js/tempo.js   WMO codes, icons, sky colour, unit helpers
js/app.js     search, data, rendering, particles
```

## License

MIT
