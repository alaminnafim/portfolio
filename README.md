# Portfolio

The portfolio site of Al Amin Khan Nafim, mechanical design engineer.

**Live site: [alaminnafim.github.io/portfolio](https://alaminnafim.github.io/portfolio/)**

[![Home page of the portfolio](Assets/share.jpg)](https://alaminnafim.github.io/portfolio/)

## What's on it

- Seven SolidWorks projects in 3D. Drag to turn a model, then use the slider to cut it open or take it apart.
- Undergraduate thesis on a shell and plate heat exchanger.
- Experience, education, certificates and a CV to download.

## How it's built

- Plain HTML, CSS and JavaScript, hosted on GitHub Pages.
- [three.js](https://threejs.org) draws the 3D models. They are exported from SolidWorks, compressed to between 18 and 420 KB each, and loaded only when needed.
- The page still works without 3D, and respects the reduced motion setting.

## Files

| Path | Contents |
| --- | --- |
| `index.html` | The main page |
| `Assets/` | Styles, scripts, images and the CV |
| `Assets/models/` | Compressed 3D models |
| `src/` | Source of the 3D code, bundled into `Assets/rotor.js` |
| `work-wrapped.html` | "Work Wrapped", 2026 in ten slides |

## Run it locally

```
python -m http.server 8000
```

Then open http://localhost:8000.

## Use

The 3D models, photos and CV are my own work and personal material. Please ask before reusing them.
