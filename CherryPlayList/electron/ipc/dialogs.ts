import { ipcMain, dialog, BrowserWindow } from 'electron';

const showOpenDialog = async (options: {
  title?: string;
  defaultPath?: string;
}): Promise<string | null> => {
  const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

  const result = await dialog.showOpenDialog(mainWindow, {
    title: options.title || 'Select Folder',
    defaultPath: options.defaultPath,
    properties: ['openDirectory'],
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return result.filePaths[0];
};

const showSaveDialog = async (options: {
  title?: string;
  defaultPath?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}): Promise<string | null> => {
  const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

  const result = await dialog.showSaveDialog(mainWindow, {
    title: options.title || 'Save File',
    defaultPath: options.defaultPath,
    filters: options.filters,
  });

  if (result.canceled || !result.filePath) {
    return null;
  }

  return result.filePath;
};

const showOpenFileDialog = async (options: {
  title?: string;
  defaultPath?: string;
  filters?: Array<{ name: string; extensions: string[] }>;
}): Promise<string | null> => {
  const mainWindow = BrowserWindow.getFocusedWindow() || BrowserWindow.getAllWindows()[0];

  const result = await dialog.showOpenDialog(mainWindow, {
    title: options.title || 'Select File',
    defaultPath: options.defaultPath,
    properties: ['openFile'],
    filters: options.filters,
  });

  if (result.canceled || result.filePaths.length === 0) {
    return null;
  }

  return result.filePaths[0];
};

export const registerDialogHandlers = (): void => {
  ipcMain.handle(
    'dialog:showOpenDialog',
    async (
      _event,
      payload: {
        title?: string;
        defaultPath?: string;
      },
    ) => {
      try {
        const path = await showOpenDialog(payload);
        return {
          success: true,
          data: path,
        };
      } catch (error) {
        return {
          success: false,
          error: (error as Error).message,
        };
      }
    },
  );

  ipcMain.handle(
    'dialog:showSaveDialog',
    async (
      _event,
      payload: {
        title?: string;
        defaultPath?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
      },
    ) => {
      try {
        const path = await showSaveDialog(payload);
        return {
          success: true,
          data: path,
        };
      } catch (error) {
        return {
          success: false,
          error: (error as Error).message,
        };
      }
    },
  );

  ipcMain.handle(
    'dialog:showOpenFileDialog',
    async (
      _event,
      payload: {
        title?: string;
        defaultPath?: string;
        filters?: Array<{ name: string; extensions: string[] }>;
      },
    ) => {
      try {
        const path = await showOpenFileDialog(payload);
        return {
          success: true,
          data: path,
        };
      } catch (error) {
        return {
          success: false,
          error: (error as Error).message,
        };
      }
    },
  );
};
