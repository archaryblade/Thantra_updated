const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronFs', {
  isElectron: true,
  pickDirectory: () => ipcRenderer.invoke('thantra:pickDirectory'),
  restoreAuthorizedDir: (dirPath) => ipcRenderer.invoke('thantra:restoreAuthorizedDir', dirPath),
  listFilesRecursive: (dirPath) => ipcRenderer.invoke('thantra:listFilesRecursive', dirPath),
  readFileBuffer: (dirPath, relPath) => ipcRenderer.invoke('thantra:readFileBuffer', dirPath, relPath),
  writePaperFile: (dirPath, relPath, textContent) =>
    ipcRenderer.invoke('thantra:writePaperFile', dirPath, relPath, textContent),
  saveExportFile: (options) => ipcRenderer.invoke('thantra:saveExportFile', options),
  pickVideoFiles: () => ipcRenderer.invoke('thantra:pickVideoFiles'),
  pickVideoDirectory: () => ipcRenderer.invoke('thantra:pickVideoDirectory'),
});
