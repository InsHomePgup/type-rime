# Changelog

## [0.6.0](https://github.com/InsHomePgup/type-rime/compare/v0.5.0...v0.6.0) (2027-01-02)

### Features

* add categorized preset picker dialog, smooth 1500-6500 frequency tiers, and high-frequency-first adaptive ordering ([a25f126](https://github.com/InsHomePgup/type-rime/commit/a25f126d66ca5b410750bb3d78a416f782880d1f))
* display package version in header, footer, and settings ([73f98a3](https://github.com/InsHomePgup/type-rime/commit/73f98a329d11fce5f4a16a924823a6705cb24d4d))
* rebrand to TypeStudio, add Ziranma 3-step module, radical fonts, unified shortcuts, and browser/Playwright verification ([935c549](https://github.com/InsHomePgup/type-rime/commit/935c5499f3386934e8a0a09f5402eee00d6c1777))
* replace Source Han fonts with Sarasa Mono SC, LXGW Neo XiHei, and ChillRoundF ([221ed35](https://github.com/InsHomePgup/type-rime/commit/221ed35f7e3e4ed8b5f0807917f0de9922139435))

### Bug Fixes

* silently track weak chars during typing and attribute multi-char errors to current target only ([4e016e2](https://github.com/InsHomePgup/type-rime/commit/4e016e2bd7ed63ade5f1a4b3639799af6ea5c582))

## [0.5.0](https://github.com/InsHomePgup/type-rime/compare/v0.4.0...v0.5.0) (2026-12-29)

### Features

* add tiger radicals practice module with example previews and 26-key reference ([7d16780](https://github.com/InsHomePgup/type-rime/commit/7d167804d1e0ec4f8bf4971a1e503b285b118865))
* treat in-composition backspaces and non-shortest codes as weak in tiger mode ([89e3ba9](https://github.com/InsHomePgup/type-rime/commit/89e3ba91f47842b0b2fdb9a18dc5849ec44fb9a8))

## [0.4.0](https://github.com/InsHomePgup/type-rime/compare/v0.3.0...v0.4.0) (2026-12-29)

### Features

* add Ziranma syllable mastery, classic literature corpus, and segmented articles ([c6e2d5f](https://github.com/InsHomePgup/type-rime/commit/c6e2d5fae594342a1e77cee9026a537ad4487b45))
* refactor to pinyin/shape dual mode, upgrade UI themes & fonts, and expand lazy-loaded articles ([af41dc5](https://github.com/InsHomePgup/type-rime/commit/af41dc5472baeb3bb36cfd67cb69aaee138cd254))
* set LXGW WenKai as default font ([37dd08b](https://github.com/InsHomePgup/type-rime/commit/37dd08ba29bfa3a3b7e80c4b3a1c9005b3fbce4c))
* **tiger:** add per-char mastery tracking and skip-mastered adaptive drills ([e073e18](https://github.com/InsHomePgup/type-rime/commit/e073e18201fecd621671110112796ac180dcd63e))
* **tiger:** add top-1500 5x100 stage drills, no-dup shuffle, and local progress ([d67c99c](https://github.com/InsHomePgup/type-rime/commit/d67c99c346b4467cf6feac35aead8221a74edab9))

### Bug Fixes

* resolve global font switching CSS cascade with UnoCSS presetWind4 ([fa93eb5](https://github.com/InsHomePgup/type-rime/commit/fa93eb56ca2bf7cd7a7eda18570402e2b844c490))

## [0.3.0](https://github.com/InsHomePgup/type-rime/compare/v0.2.0...v0.3.0) (2026-12-25)

### Features

* restrict Quanpin & Ziranma to articles, add Cloudflare Pages auto-deploy ([81ec2ff](https://github.com/InsHomePgup/type-rime/commit/81ec2ff8e2b2712b763f197408f04b1f277a7dca))

## 0.2.0 (2026-12-25)

### Features

* implement Phase 1 Rime static DB compiler, Ziranma algebra & tests ([951957f](https://github.com/InsHomePgup/type-rime/commit/951957f14bd780c4a29ec05ff8e3d5d2ddba7485))
* implement Phase 2 unified 3-scheme typing engine, studio UI & virtual keyboard ([9e059f0](https://github.com/InsHomePgup/type-rime/commit/9e059f0c9445f98282e79853c9818ef5cceb428c))
* implement Phase 3 tiered drills, flashcards, reference charts & articles hub ([a2c552a](https://github.com/InsHomePgup/type-rime/commit/a2c552a57b377d4d982c12419bb6945de8c37be3))
* refactor to native-IME follow-typing studio and adopt MiSans typography ([a4389f5](https://github.com/InsHomePgup/type-rime/commit/a4389f530c0bcba9ec5a0584cd12aa642025d123))
