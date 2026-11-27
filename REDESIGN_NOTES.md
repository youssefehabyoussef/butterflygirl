# ButterflyGirl Dreamy / Magical Redesign

This update keeps the existing Flask/Jinja structure, social-card macro, live-status API, language switch, VOD panel, and existing Easter-egg scripts. It adds a separate `redesign.css` layer and a dependency-free `magic.js` ambience layer.

## Visual changes
- Deep plum / lavender palette, translucent sticky navigation, softer borders, and luminous surfaces.
- Clearer hero hierarchy, floating portrait stage, orbit rings, and calmer card layout.
- Improved responsive breakpoints for tablet and mobile.
- Ambient canvas fireflies/stars, portrait tilt, hover cursor, and click sparkle on fine-pointer devices.
- Respects `prefers-reduced-motion`; disables the custom cursor on touch devices.

## Run locally

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
python run.py
```

Open the local URL printed by Flask. Existing `?test=offline`, `?test=twitch`, `?test=kick`, `?test=youtube`, `?test=tiktok`, `?test=multi`, and `?test=vods` modes remain available if supported by the app's existing routes.

## Validation note
Python compilation passed. The automated pytest suite could not be collected in this environment because Flask is not installed and network access was unavailable to install the requirements. Run `python -m pytest -q` in the project environment after installing requirements.
