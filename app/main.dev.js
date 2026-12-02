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
import { app, BrowserWindow, ipcMain } from 'electron';
import MenuBuilder from './menu';
import FileManager from './FileManager';

const fs = require('fs');
const remoteMain = require('@electron/remote/main');

remoteMain.initialize();

let mainWindow = null;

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

  const fileManager = new FileManager(mainWindow);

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

  const characterFile = findCharacterFileArg(process.argv);
  if (characterFile) {
    mainWindow.webContents.once('did-finish-load', () => {
      fileManager.openFile([characterFile]);
    });
  }

  mainWindow.on('closed', () => {
    clearInterval(autoSaveInterval);
    mainWindow = null;
  });
});
