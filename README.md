# Diet Coke — Scroll Showcase Website

A sleek, scroll-driven Diet Coke product showcase built with a brushed silver, jet black, and electric red (`#000000`, `#F70000`, `#E6E6E5`, `#A7A7A7`, `#7D7C7C`) palette, a floating frosted glass navigation bar, and a silky 96-frame full-bleed canvas animation.

## Features

- **Full-bleed scroll animation background** with off-thread `ImageBitmap` decoding, sub-frame crossfade blending, and damped scroll physics.
- **Scroll-synced editorial text beats** that fade in around the centered Diet Coke can.
- **Floating frosted glass navigation bar** that adapts between light silver glass and dark smoked glass over the heritage band.
- **Interactive Nutrition / Ingredients / Can Formats tabs** and store finder form.
- **Zero build step** — pure static site ready for instant deployment on Vercel.

## Project Structure

```text
├── index.html      # Main website & inline scroll animation engine
├── frames/         # 96 optimized JPEG animation frames (1024×576, ~3.3 MB total)
├── images/         # Optimized showcase photography (image_1.jpg – image_3.jpg)
├── vercel.json     # Vercel routing & immutable asset caching headers
├── serve.ps1       # Lightweight local PowerShell dev server (Windows)
└── .gitignore
```

## Deploy to Vercel

1. Go to [vercel.com/new](https://vercel.com/new) and import this GitHub repository.
2. Keep the default static settings:
   - **Framework Preset**: `Other`
   - **Root Directory**: `./`
   - **Build Command**: *(leave empty)*
   - **Output Directory**: *(leave empty / `.`)*
3. Click **Deploy**. `vercel.json` automatically configures clean URLs and long-term caching for `/frames/*` and `/images/*`.

## Run Locally (Windows)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\serve.ps1 -Port 8080
```

Then open `http://localhost:8080/`.
