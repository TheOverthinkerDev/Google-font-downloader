// Electron shell: wires the IPC contract (see CONTRACT.md) to gfonts.js + installer.js.
const { app, BrowserWindow, ipcMain, shell, clipboard, nativeImage, ClipboardItem, nativeTheme } = require('electron');
const path = require('path');
const os = require('os');
const fs = require('fs');
const gfonts = require('./gfonts');
const installer = require('./installer');

const CONCURRENCY = 4;

function createWindow() {
  const win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 900, minHeight: 600,
    title: 'FontDock',
    icon: path.join(__dirname, '..', '..', 'build', 'icon.ico'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false },
  });
  win.removeMenu();
  // the app is a single page: links (font descriptions) open in the system browser, any other navigation
  // (including a file dropped on the window) is refused
  const openExt = (url) => { if (/^https?:\/\//.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { openExt(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { e.preventDefault(); openExt(url); });
  // only clipboard write (icon "copy HTML" uses navigator.clipboard.writeText); no read, camera, etc.
  const allowed = (perm) => perm === 'clipboard-sanitized-write';
  win.webContents.session.setPermissionRequestHandler((_wc, perm, cb) => cb(allowed(perm)));
  win.webContents.session.setPermissionCheckHandler((_wc, perm) => allowed(perm));
  win.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  return win;
}

// IPC arguments come from the renderer: check shape before they reach the network, registry or disk
const isName = (s) => typeof s === 'string' && s.length > 0 && s.length <= 100 && !/[\u0000-\u001f]/.test(s);
function familyList(families) {
  if (!Array.isArray(families) || families.length > 2000 || !families.every(isName)) throw new Error('bad families');
  return [...new Set(families)];
}

ipcMain.handle('catalog', () => gfonts.getCatalog());
ipcMain.handle('installed', () => installer.listInstalledFamilies());
ipcMain.handle('user-installed', () => installer.listUserFamilies());
ipcMain.handle('uninstall', async (_e, families) => {
  return installer.uninstallFamilies(familyList(families));
});
ipcMain.handle('detail', (_e, family) => {
  if (!isName(family)) throw new Error('bad family');
  return gfonts.getFamilyDetail(family);
});
ipcMain.handle('tags', () => gfonts.getTags());
ipcMain.handle('icons', () => gfonts.getIconCatalog());
ipcMain.handle('icon-svg', (_e, name, opts) => {
  if (typeof name !== 'string' || !/^[a-z0-9_]{1,80}$/.test(name)) throw new Error('bad icon name');
  if (opts != null && typeof opts !== 'object') throw new Error('bad icon options');
  return gfonts.getIconSvg(name, opts || {});
});
ipcMain.handle('copy-svg', (_e, svg) => {
  if (typeof svg !== 'string' || !svg.startsWith('<svg') || svg.length > 1e6) throw new Error('not an svg');
  clipboard.writeText(svg);
});
ipcMain.handle('copy-png', async (_e, dataUrl) => {
  const s = String(dataUrl);
  if (!s.startsWith('data:image/png;base64,') || s.length > 20e6) throw new Error('not a png');
  const buf = Buffer.from(s.slice(22), 'base64');
  if (nativeImage.createFromBuffer(buf).isEmpty()) throw new Error('not a png');
  // Electron 45: clipboard.write is the async web-style API taking ClipboardItem[]
  await clipboard.write([new ClipboardItem({ 'image/png': new Blob([buf], { type: 'image/png' }) })]);
});

ipcMain.handle('install', async (event, families, opts) => {
  const variant = (opts && opts.variant) || 'all';
  if (!['all', 'static', 'variable'].includes(variant)) throw new Error('bad variant');
  const send = (msg) => { if (!event.sender.isDestroyed()) event.sender.send('install-progress', msg); };
  const queue = familyList(families);
  const results = {};
  async function worker() {
    for (let family; (family = queue.shift()) !== undefined;) {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fontdock-'));
      try {
        send({ family, state: 'downloading' });
        const files = await gfonts.downloadFamily(family, dir, (done, total) => send({ family, state: 'downloading', done, total }), variant);
        send({ family, state: 'installing' });
        await installer.installFonts(files);
        send({ family, state: 'done' });
        results[family] = 'done';
      } catch (e) {
        send({ family, state: 'error', error: String(e && e.message || e) });
        results[family] = 'error';
      } finally {
        fs.rmSync(dir, { recursive: true, force: true });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  return results;
});

// theme: 'system' (follow Windows) | 'light' | 'dark', saved in userData so it applies before the first paint;
// FONTDOCK_THEME=dark|light overrides it for testing
const THEMES = ['system', 'light', 'dark'];
const settingsFile = () => path.join(app.getPath('userData'), 'settings.json');
function readTheme() {
  try { const t = JSON.parse(fs.readFileSync(settingsFile(), 'utf8')).theme; return THEMES.includes(t) ? t : 'system'; } catch { return 'system'; }
}
ipcMain.handle('get-theme', () => nativeTheme.themeSource);
ipcMain.handle('set-theme', (_e, theme) => {
  if (!THEMES.includes(theme)) throw new Error('bad theme');
  nativeTheme.themeSource = theme;
  fs.mkdirSync(app.getPath('userData'), { recursive: true });
  fs.writeFileSync(settingsFile(), JSON.stringify({ theme }));
});
// one window: a second launch focuses the running app instead of racing it on the registry
let mainWin = null;
if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', () => { if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); } });
  app.whenReady().then(() => {
    nativeTheme.themeSource = ['dark', 'light'].includes(process.env.FONTDOCK_THEME) ? process.env.FONTDOCK_THEME : readTheme();
    mainWin = createWindow();
  });
}
app.on('window-all-closed', () => app.quit());
