import fs from 'fs';
import { dialog } from 'electron';

const dndFilters = [{ name: 'Character', extensions: ['dnd'] }];

class FileManager {
  savePath = undefined;
  mainWindow;

  constructor(mainWindow) {
    this.mainWindow = mainWindow;
  }

  dispatch(action) {
    return this.mainWindow.webContents.executeJavaScript(
      `document.store.dispatch(${JSON.stringify(action)})`
    );
  }

  getState() {
    return this.mainWindow.webContents.executeJavaScript(
      `JSON.stringify(document.store.getState())`
    );
  }

  openFile(path) {
    if (path && path[0]) {
      this.savePath = path[0];
      fs.readFile(path[0], 'utf8', (err, data) => {
        if (err) {
          return;
        }

        this.dispatch({ type: 'LOAD_CHARACTER', payload: data }).catch(
          console.error
        );
      });
    }
  }

  async writeState(fileName, state) {
    this.savePath = fileName;
    try {
      await fs.promises.writeFile(fileName, state);
    } catch (err) {
      await this.dispatch({
        type: 'FAILED_TO_SAVE_CHARACTER',
        payload: this.savePath,
        cameFromRemoteSource: true
      });
      return;
    }
    await this.dispatch({
      type: 'SAVED_CHARACTER',
      payload: this.savePath,
      cameFromRemoteSource: true
    });
  }

  async askForSavePath() {
    const { canceled, filePath } = await dialog.showSaveDialog(
      this.mainWindow,
      { filters: dndFilters }
    );
    return canceled ? undefined : filePath;
  }

  async saveFile() {
    try {
      const state = await this.getState();
      const fileName = this.savePath || (await this.askForSavePath());
      if (fileName === undefined) return;
      await this.writeState(fileName, state);
    } catch (e) {
      console.error(e);
    }
  }

  async saveAs() {
    try {
      const state = await this.getState();
      const fileName = await this.askForSavePath();
      if (fileName === undefined) return;
      await this.writeState(fileName, state);
    } catch (e) {
      console.error(e);
    }
  }
}

export default FileManager;
