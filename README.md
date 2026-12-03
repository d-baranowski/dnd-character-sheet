# D&D Character Sheet Manager
A 5e character sheet that looks like the paper one, with real 3D dice.
Built with Electron and React.

![Rolling an attack with advantage: dice tumble across the sheet](docs/screenshots/attack-roll.png)

## Features

- **Click to roll.** In Play mode, click any skill, saving throw, ability,
  initiative or attack on the sheet. Shift-click rolls with advantage,
  Option-click with disadvantage.
- **3D physics dice.** Numbered d4 to d100 dice are thrown across the window.
  They bounce off each other and the window edges, cast shadows, and land flat
  on the result, with sound.
- **Attacks roll to hit and damage together.** A natural 20 doubles the damage
  dice; a natural 1 is a fumble.
- **Damage and healing effects.** The screen shakes and flashes red with
  floating numbers, glows green when healed, and pulses when you're down to
  your last hit points.
- **Dice panel.** Roll buttons for the open pages, quick d4 to d100 buttons,
  any notation (`2d6+3`), an advantage toggle, recent rolls, volume and mute.
- **Several pages at once.** The tabs toggle pages on and off; open ones sit
  side by side on one canvas. Two-finger scroll pans, pinch zooms, and Cmd+0
  fits them all.
- **Play / Edit / Copy modes.** Play rolls, Edit (Cmd+E) opens the editors for
  data entry, and Copy puts a clean value on the clipboard, such as
  `Persuasion +7` or `Rapier: +4 to hit, 1d8+2 Piercing`.
- **PDF export.** File → Export PDF (Cmd+Shift+E) saves every page as US Letter.
- **Short and long rests.** Spend hit dice with a real roll that heals you; the
  campfire takes a long rest.
- **Scriptable.** A local API, a `dnd` command-line tool, and an MCP server let
  you or an AI assistant roll dice and apply damage in the running app.
- Also: SRD spells and features, automatic modifiers and proficiency, an
  alignment picker, and character portraits.

![Result card for an attack: 20 to hit with advantage, 3 piercing damage](docs/screenshots/attack-result.png)

![Stats, inventory and spells pages open side by side, with the dice panel](docs/screenshots/pages.png)

## Examples

With the app running:

```bash
pnpm dnd attack rapier --adv     # roll to hit with advantage, plus damage
pnpm dnd check persuasion        # skill check; misspellings are fine ("persuation")
pnpm dnd save dex                # saving throw
pnpm dnd init                    # initiative
pnpm dnd roll 8d6 Fireball       # any dice
pnpm dnd damage 7 slashing       # take a hit (screen shake, red flash)
pnpm dnd heal 5
pnpm dnd status                  # the character's numbers at a glance
```

```text
$ pnpm dnd attack rapier --adv
Rapier (advantage): 20 to hit (d20 16/15 +4); damage 3 Piercing (1d8+2: 1+2)
```

The same actions are available to AI assistants over MCP (`mcp/server.mjs`;
`.mcp.json` registers it for Claude Code in this repo), for example
"roll Lyra's stealth with disadvantage" or "she takes 9 fire damage".

## Download

Get the macOS (Apple Silicon) build from
[Releases](https://github.com/d-baranowski/dnd-character-sheet/releases/latest).
The app isn't signed: the first time, right-click it and choose Open, or run
`xattr -dr com.apple.quarantine /Applications/dnd-character-sheet.app`.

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

