# 3D Flow — One Page

Minimal one-page site with a moving 3D background using Three.js.

Files added:

- `index.html` — single page markup
- `styles.css` — styles and layout
- `main.js` — ES module using Three.js CDN

How to run

1. Open `index.html` in a modern browser (Chrome, Edge, Firefox).
2. For local development with live reload, serve the folder with a static server, e.g.:

```powershell
# from c:\Users\User\Documents\my-site
python -m http.server 8000
# then open http://localhost:8000
```

Notes

- Uses an ES module import of Three.js from a CDN, so no build step required.
- If the user prefers a heavier scene or effects (shaders, postprocessing), I can add them.
