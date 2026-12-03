/* eslint global-require: 0, flowtype-errors/show-errors: 0 */

/**
 * This module executes inside of electron's main process. You can start
 * electron renderer process from here and communicate with the other processes
 * through IPC.
 *
 * When running `pnpm build` or `pnpm build-main`, this file is compiled to
 * `./app/main.prod.js` using webpack. This gives us some performance wins.
 *
 * @flow
 */
import { app, BrowserWindow, ipcMain, dialog } from 'electron';
import MenuBuilder from './menu';
import FileManager from './FileManager';
import { startControlServer } from './controlServer';

const fs = require('fs');
const remoteMain = require('@electron/remote/main');

remoteMain.initialize();

// Dice sounds play without a click first (rolls can come from the CLI/MCP).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');

let mainWindow = null;
let fileManager = null;
let pageLoaded = false;
// A .dnd opened from Finder before the window exists.
let pendingOpenFile = null;

const openCharacterFile = filePath => {
  if (fileManager && pageLoaded) {
    fileManager.openFile([filePath]);
  } else {
    pendingOpenFile = filePath;
  }
};

// macOS: double-clicking a .dnd in Finder, or dropping it on the Dock icon.
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  openCharacterFile(filePath);
});

// Only check for updates in a packaged build, and never let a missing or
// unreachable update feed crash the app.
const getAutoUpdater = () => {
  if (!app.isPackaged) return null;
  try {
    return require('electron-updater').autoUpdater;
  } catch (e) {
    console.error(e);
    return null;
  }
};
const autoUpdater = getAutoUpdater();

// The first argv entry that names an existing .dnd file, if any.
const findCharacterFileArg = argv =>
  argv
    .slice(1)
    .find(
      arg =>
        typeof arg === 'string' &&
        arg.toLowerCase().endsWith('.dnd') &&
        fs.existsSync(arg)
    );

if (process.env.NODE_ENV === 'production') {
  const sourceMapSupport = require('source-map-support');
  sourceMapSupport.install();
}

if (
  process.env.NODE_ENV === 'development' ||
  process.env.DEBUG_PROD === 'true'
) {
  const path = require('path');
  const p = path.join(__dirname, '..', 'app', 'node_modules');
  require('module').globalPaths.push(p);
}

/**
 * Add event listeners...
 */

// when the update has been downloaded and is ready to be installed, notify the BrowserWindow
if (autoUpdater) {
  autoUpdater.on('update-downloaded', () => {
    if (mainWindow) mainWindow.webContents.send('updateReady');
  });
  autoUpdater.on('error', err => console.error('autoUpdater:', err.message));
}

// Export the sheet to PDF: the renderer has laid out every page in its print
// layer; print it to US Letter pages and save where the user picks.
ipcMain.handle('export-pdf', async (event, { name } = {}) => {
  const win = BrowserWindow.fromWebContents(event.sender);
  const path = require('path');
  const safeName = String(name || 'Character').replace(/[\\/:*?"<>|]+/g, '-');
  const folder =
    fileManager && fileManager.savePath ? path.dirname(fileManager.savePath) : app.getPath('documents');
  // DND_EXPORT_PDF_TO skips the dialog (automated checks).
  const { canceled, filePath } = process.env.DND_EXPORT_PDF_TO
    ? { canceled: false, filePath: process.env.DND_EXPORT_PDF_TO }
    : await dialog.showSaveDialog(win, {
        defaultPath: path.join(folder, `${safeName}.pdf`),
        filters: [{ name: 'PDF', extensions: ['pdf'] }]
      });
  if (canceled || !filePath) return { path: null };
  const pdf = await event.sender.printToPDF({
    pageSize: 'Letter',
    printBackground: true,
    margins: { marginType: 'none' },
    preferCSSPageSize: true
  });
  await fs.promises.writeFile(filePath, pdf);
  return { path: filePath };
});

// when receiving a quitAndInstall signal, quit and install the new version ;)
ipcMain.on('quitAndInstall', () => {
  if (autoUpdater) autoUpdater.quitAndInstall();
});

app.on('window-all-closed', () => {
  // Respect the OSX convention of having the application in memory even
  // after all windows have been closed
  if (process.platform !== 'darwin') {
    app.quit();
  }
});

app.on('ready', async () => {
  if (autoUpdater) {
    autoUpdater.checkForUpdates().catch(err => {
      console.error('autoUpdater:', err.message);
    });
  }

  mainWindow = new BrowserWindow({
    show: false,
    width: 1024,
    height: 728,
    webPreferences: {
      webSecurity: false,
      // The renderer uses require('electron'), @electron/remote and Node APIs
      nodeIntegration: true,
      contextIsolation: false
    }
  });
  remoteMain.enable(mainWindow.webContents);

  fileManager = new FileManager(mainWindow);
  startControlServer(() => mainWindow);

  const autoSaveInterval = setInterval(() => {
    if (fileManager.savePath) {
      fileManager.saveFile();
    }
  }, 60 * 1000);

  const menuBuilder = new MenuBuilder(mainWindow, fileManager);
  menuBuilder.buildMenu();

  mainWindow.loadURL(`file://${__dirname}/app.html`);

  // @TODO: Use 'ready-to-show' event
  //        https://github.com/electron/electron/blob/master/docs/api/browser-window.md#using-ready-to-show-event
  mainWindow.webContents.on('did-finish-load', () => {
    if (!mainWindow) {
      throw new Error('"mainWindow" is not defined');
    }
    // ELECTRON_SHOW_INACTIVE=1 shows the window without taking focus
    if (process.env.ELECTRON_SHOW_INACTIVE) {
      mainWindow.showInactive();
    } else {
      mainWindow.show();
      mainWindow.focus();
    }
  });

  const characterFile = pendingOpenFile || findCharacterFileArg(process.argv);
  pendingOpenFile = null;
  let firstLoad = true;
  mainWindow.webContents.on('did-finish-load', () => {
    pageLoaded = true;
    // On a reload the page starts empty while savePath still points at the
    // character's file: load it again, or the next autosave would overwrite
    // the file with a blank sheet.
    const file = pendingOpenFile || (firstLoad ? characterFile : fileManager.savePath);
    firstLoad = false;
    pendingOpenFile = null;
    if (file) fileManager.openFile([file]);
  });
  mainWindow.webContents.on('did-start-loading', () => {
    pageLoaded = false;
  });

  mainWindow.on('closed', () => {
    clearInterval(autoSaveInterval);
    mainWindow = null;
    fileManager = null;
    pageLoaded = false;
  });
});
