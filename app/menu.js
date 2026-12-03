// @flow
import fs from 'fs';
import { app, Menu, BrowserWindow, dialog } from 'electron';

const path = require('path');

export default class MenuBuilder {
  mainWindow: BrowserWindow;
  fileManager;

  constructor(mainWindow: BrowserWindow, fileManager) {
    this.mainWindow = mainWindow;
    this.fileManager = fileManager;
  }

  buildMenu() {
    if (
      process.env.NODE_ENV === 'development' ||
      process.env.DEBUG_PROD === 'true'
    ) {
      this.setupDevelopmentEnvironment();
    }

    const template =
      process.platform === 'darwin'
        ? this.buildMacTemplate()
        : this.buildDefaultTemplate();

    const menu = Menu.buildFromTemplate(template);
    Menu.setApplicationMenu(menu);

    return menu;
  }

  setupDevelopmentEnvironment() {
    this.mainWindow.webContents.openDevTools();
    this.mainWindow.webContents.on('context-menu', (e, props) => {
      const { x, y } = props;

      Menu.buildFromTemplate([
        {
          label: 'Inspect element',
          click: () => {
            this.mainWindow.webContents.inspectElement(x, y);
          }
        }
      ]).popup(this.mainWindow);
    });
  }

  // macOS: the first menu is always the app menu, so File gets its own.
  buildMacTemplate() {
    const fileItems = this.buildDefaultTemplate()[0].submenu.map(item => ({
      ...item,
      label: item.label ? item.label.replace('&', '') : item.label
    }));
    return [
      { role: 'appMenu' },
      { label: 'File', submenu: fileItems },
      { role: 'editMenu' },
      {
        label: 'View',
        submenu: [
          { role: 'togglefullscreen' },
          { type: 'separator' },
          { role: 'toggleDevTools', accelerator: 'Alt+Command+I' }
        ]
      },
      { role: 'windowMenu' }
    ];
  }

  buildDarwinTemplate() {
    const subMenuAbout = {
      label: 'Electron',
      submenu: [
        { label: 'Services', submenu: [] },
        { type: 'separator' },
        {
          label: 'Hide Others',
          accelerator: 'Command+Shift+H',
          selector: 'hideOtherApplications:'
        },
        { label: 'Show All', selector: 'unhideAllApplications:' },
        { type: 'separator' },
        {
          label: 'Quit',
          accelerator: 'Command+Q',
          click: () => {
            app.quit();
          }
        }
      ]
    };
    const subMenuEdit = {
      label: 'Edit',
      submenu: [
        { label: 'Undo', accelerator: 'Command+Z', selector: 'undo:' },
        { label: 'Redo', accelerator: 'Shift+Command+Z', selector: 'redo:' },
        { type: 'separator' },
        { label: 'Cut', accelerator: 'Command+X', selector: 'cut:' },
        { label: 'Copy', accelerator: 'Command+C', selector: 'copy:' },
        { label: 'Paste', accelerator: 'Command+V', selector: 'paste:' },
        {
          label: 'Select All',
          accelerator: 'Command+A',
          selector: 'selectAll:'
        }
      ]
    };
    const subMenuViewDev = {
      label: 'View',
      submenu: [
        {
          label: 'Reload',
          accelerator: 'Command+R',
          click: () => {
            this.mainWindow.webContents.reload();
          }
        },
        {
          label: 'Toggle Full Screen',
          accelerator: 'Ctrl+Command+F',
          click: () => {
            this.mainWindow.setFullScreen(!this.mainWindow.isFullScreen());
          }
        },
        {
          label: 'Toggle Developer Tools',
          accelerator: 'Alt+Command+I',
          click: () => {
            this.mainWindow.webContents.toggleDevTools();
          }
        }
      ]
    };
    const subMenuViewProd = {
      label: 'View',
      submenu: [
        {
          label: 'Toggle Full Screen',
          accelerator: 'Ctrl+Command+F',
          click: () => {
            this.mainWindow.setFullScreen(!this.mainWindow.isFullScreen());
          }
        }
      ]
    };
    const subMenuWindow = {
      label: 'Window',
      submenu: [
        {
          label: 'Minimize',
          accelerator: 'Command+M',
          selector: 'performMiniaturize:'
        },
        { label: 'Close', accelerator: 'Command+W', selector: 'performClose:' },
        { type: 'separator' },
        { label: 'Bring All to Front', selector: 'arrangeInFront:' }
      ]
    };

    const subMenuView =
      process.env.NODE_ENV === 'development' ? subMenuViewDev : subMenuViewProd;

    return [subMenuAbout, subMenuEdit, subMenuView, subMenuWindow];
  }

  buildDefaultTemplate() {
    const templateDefault = [
      {
        label: '&File',
        submenu: [
          {
            label: '&Open',
            accelerator: 'CmdOrCtrl+O',
            click: async () => {
              const { canceled, filePaths } = await dialog.showOpenDialog(
                this.mainWindow,
                {
                  properties: ['openFile'],
                  filters: [{ name: 'Character', extensions: ['dnd'] }]
                }
              );
              if (!canceled) {
                this.fileManager.openFile(filePaths);
              }
            }
          },
          {
            label: '&Save',
            accelerator: 'CmdOrCtrl+S',
            click: () => {
              this.fileManager.saveFile();
            }
          },
          {
            label: 'Export &PDF…',
            accelerator: 'CmdOrCtrl+Shift+E',
            click: () => {
              this.mainWindow.webContents.send('pdf:request');
            }
          },
          {
            label: '&Save As',
            accelerator: 'CmdOrCtrl+Shift+S',
            click: () => {
              this.fileManager.saveAs();
            }
          },
          {
            label: '&Close',
            accelerator: 'CmdOrCtrl+W',
            click: () => {
              this.mainWindow.close();
            }
          }
        ]
      },
      {
        label: '&View',
        submenu:
          process.env.NODE_ENV === 'development'
            ? [
                {
                  label: '&Reload',
                  accelerator: 'Ctrl+R',
                  click: () => {
                    this.mainWindow.webContents.reload();
                  }
                },
                {
                  label: 'Toggle &Full Screen',
                  accelerator: 'F11',
                  click: () => {
                    this.mainWindow.setFullScreen(
                      !this.mainWindow.isFullScreen()
                    );
                  }
                },
                {
                  label: 'Toggle &Developer Tools',
                  accelerator: 'Alt+Ctrl+I',
                  click: () => {
                    this.mainWindow.webContents.toggleDevTools();
                  }
                }
              ]
            : [
                {
                  label: 'Toggle &Full Screen',
                  accelerator: 'F11',
                  click: () => {
                    this.mainWindow.setFullScreen(
                      !this.mainWindow.isFullScreen()
                    );
                  }
                }
              ]
      },
      {
        label: 'Edit',
        submenu: [
          /* { label: "Undo", accelerator: "CmdOrCtrl+Z", selector: "undo:" },
          { label: "Redo", accelerator: "Shift+CmdOrCtrl+Z", selector: "redo:" }, */
          { label: 'Cut', accelerator: 'CmdOrCtrl+X', selector: 'cut:' },
          { label: 'Copy', accelerator: 'CmdOrCtrl+C', selector: 'copy:' },
          { label: 'Paste', accelerator: 'CmdOrCtrl+V', selector: 'paste:' }
          /* { label: "Select All", accelerator: "CmdOrCtrl+A", selector: "selectAll:" } */
        ]
      },
      {
        label: '&Synchronise',
        submenu: [
          {
            label: 'Join Room',
            click: () => {
              this.mainWindow.webContents.executeJavaScript(
                `document.store.dispatch({type: "JOIN_WEB_RTC_ROOM"})`
              );
            }
          }
        ]
      }
    ];

    return templateDefault;
  }
}
