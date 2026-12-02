# D&D Character Sheet Manager
Built using Electron & React.

Esthetically pleasing 5e Character sheet with many useful features.
 
* SRD Content for spells and feats
* Automatic long rest
* Animated health bar
* 3d animated hit dice menu
* Pretty alignment picker
* Auto calculated values from modifiers

[![Alt text](example.png?raw=true "Screen shoot")](
https://www.youtube.com/watch?v=4BCLUY1GEWU&list=PLxEsTDd6C5F4nDbgDgNLImzM1Ck_bN61T)

[Watch Demo Here](
https://www.youtube.com/watch?v=4BCLUY1GEWU&list=PLxEsTDd6C5F4nDbgDgNLImzM1Ck_bN61T)

[Download](https://github.com/d-baranowski/dnd-character-sheet/releases/latest)
Your operating system will warn you against installing it because I didnt bother signing the application.   
## Run

Requires Node 20+ and [pnpm](https://pnpm.io).

```bash
$ pnpm install
$ pnpm dev     # webpack-dev-server for the renderer (live reload) + Electron main process
$ pnpm build   # production bundles: app/main.prod.js and app/dist/
$ pnpm start   # builds, then runs the built app (pass a .dnd path to open it: pnpm start path/to/file.dnd)
```

## Packaging

To package an unsigned arm64 macOS app (`release/mac-arm64/dnd-character-sheet.app` and a `.dmg` in `release/`):

```bash
$ pnpm package
```

:bulb: You can debug your production build with devtools by setting the `DEBUG_PROD` env variable:
```bash
DEBUG_PROD=true pnpm package
```

