# November Strength · Version 2
A static, mobile-first 12-week workout tracker. Open index.html or serve with `python -m http.server 8000`. No dependencies or build step.

## GitHub Pages
Version 2 lives under `v2/` in this repository. Open `/Fitness-app/v2/` on GitHub Pages. The original root app and its browser storage are unchanged.

## Data
Each day has six exercises and three sets. Known starting weights are prefilled; unknown weights are blank. All inputs autosave locally. Submit validates all sets and copies actual values to the next week's matching day unless it has already been edited or submitted. Later weeks without saved values inherit the most recent submitted workout. Corrections can be submitted again. Export JSON from settings and import to restore. Data is browser/origin specific; GitHub does not store workout history. Calendar export provides recurring reminders; browser reminders only work while the page is running and permission is granted. Calendar reminders do not automatically cancel after workout completion.

## Scope
Reconstructed from requirements, not original source. Exercise selection for unspecified slots is a proposed default. No automatic deload is applied because the requested carry-forward behavior preserves actual numbers. Review loads, especially machine-specific loads, before use. No backend or AI service.
