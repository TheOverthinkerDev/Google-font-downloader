const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('fontdock', {
  catalog: () => ipcRenderer.invoke('catalog'),
  installed: () => ipcRenderer.invoke('installed'),
  userInstalled: () => ipcRenderer.invoke('user-installed'),
  uninstall: (families) => ipcRenderer.invoke('uninstall', families),
  detail: (family) => ipcRenderer.invoke('detail', family),
  install: (families, opts) => ipcRenderer.invoke('install', families, opts),
  tags: () => ipcRenderer.invoke('tags'),
  getTheme: () => ipcRenderer.invoke('get-theme'),
  setTheme: (theme) => ipcRenderer.invoke('set-theme', theme),
  icons: () => ipcRenderer.invoke('icons'),
  iconSvg: (name, opts) => ipcRenderer.invoke('icon-svg', name, opts),
  copySvg: (svg) => ipcRenderer.invoke('copy-svg', svg),
  copyPng: (dataUrl) => ipcRenderer.invoke('copy-png', dataUrl),
  onProgress: (cb) => {
    const h = (_e, msg) => cb(msg);
    ipcRenderer.on('install-progress', h);
    return () => ipcRenderer.removeListener('install-progress', h);
  },
});
