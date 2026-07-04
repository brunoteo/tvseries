# PWA install support (Android home screen)

## Goal

Make the app installable to an Android home screen as a standalone PWA. No
offline support, no push notifications, no iOS-specific handling — Android
Chrome install only.

## Naming

- `name`: "TV Series Tracker"
- `short_name`: "TV Tracker" (home-screen label)
- `description`: "Track what you watch."

## Manifest

New file `src/app/manifest.ts` using Next's `MetadataRoute.Manifest`:

```ts
{
  name: 'TV Series Tracker',
  short_name: 'TV Tracker',
  description: 'Track what you watch.',
  start_url: '/',
  display: 'standalone',
  background_color: '#191610',
  theme_color: '#191610',
  icons: [
    { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icon-maskable-192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
    { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
}
```

`background_color`/`theme_color` match `--color-base` (`#191610`) so the
Android splash screen and system UI match the app's existing dark theme.

## Icon

- Design: dark ink (`#191610`) rounded-square background, gold (`#e7b768`)
  play-triangle glyph centered — matches existing gold-on-dark aesthetic.
- SVG source lives at `src/assets/icon.svg`. A second SVG
  (`src/assets/icon-maskable.svg`) has the glyph scaled down to fit Android's
  maskable safe zone (icon content within the inner ~80% circle so masking
  shapes — circle, squircle, rounded square — don't clip it).
- Rasterize both SVGs to PNG at 192×192 and 512×512 using `rsvg-convert`
  (available locally), output directly into `public/`:
  - `public/icon-192.png`, `public/icon-512.png` (purpose: any)
  - `public/icon-maskable-192.png`, `public/icon-maskable-512.png` (purpose: maskable)
- Also generate `public/apple-touch-icon.png` (180×180, from the non-maskable
  SVG) — harmless to include even though this is an Android-only target.
- This is a one-time generation step (script or inline commands), not a build-time
  dependency — no new npm packages required.

## Wiring

- `src/app/layout.tsx`: confirm Next's `Metadata`/`viewport` export correctly
  links the manifest and sets `themeColor` (check
  `node_modules/next/dist/docs` for this Next version's exact convention
  before implementing — do not assume from training data, per AGENTS.md).
- No custom install-prompt UI. Chrome on Android surfaces its native install
  banner/menu item automatically once the manifest + icons + HTTPS criteria
  are met.
- No service worker, no offline caching, no push notifications — explicitly
  out of scope.

## Testing

- `npm run build && npm run start`, then in Chrome DevTools: Application panel
  → Manifest (verify parsed correctly, icons resolve) and Lighthouse PWA
  audit (installability check).
- Manual check on an actual Android device/Chrome: "Add to Home screen" /
  install prompt appears, installed app launches standalone (no address bar),
  icon and splash screen match theme.

## Out of scope

- Offline support / service worker (e.g. Serwist)
- Web push notifications
- iOS-specific install prompting
- Custom in-app "install" button/banner
