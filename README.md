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

## Dice, play mode and remote control

- **Play / Edit** (top centre, Cmd+E): in play mode click a skill, save, ability,
  initiative or attack to roll it (Shift = advantage, Option = disadvantage); in
  edit mode clicks open the editors as before.
- **Dice panel** (d20 button, top right): roll buttons for the open pages, any
  dice notation, volume and mute.
- **Pages**: the tabs at the bottom toggle pages; open several and pan between
  them (two-finger scroll pans, pinch zooms, Cmd+0 fits everything).

The running app listens on `127.0.0.1:47823` (`DND_CONTROL_PORT` to change it):

```bash
pnpm dnd attack rapier --adv     # 3D attack roll + damage
pnpm dnd check persuasion
pnpm dnd save dex
pnpm dnd roll 2d6+3 Fireball
pnpm dnd damage 7 slashing       # hit effects; `pnpm dnd heal 5`
pnpm dnd status
```

`mcp/server.mjs` exposes the same as MCP tools (`get_character`, `roll_attack`,
`roll_check`, `roll_dice`, `apply_damage`, `heal`); `.mcp.json` registers it for
Claude Code in this repo.

## Packaging

To package an unsigned arm64 macOS app (`release/mac-arm64/dnd-character-sheet.app` and a `.dmg` in `release/`):

```bash
$ pnpm package
```

:bulb: You can debug your production build with devtools by setting the `DEBUG_PROD` env variable:
```bash
DEBUG_PROD=true pnpm package
```

