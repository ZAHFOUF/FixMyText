import { app, BrowserWindow, ipcMain, shell } from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { popup } from "./popup";
import { defaults, load, save, validate } from "./config";
import { Codex } from "./codex";
import { Operations } from "./process";
import { prompt, revisionPrompt, type Revision } from "./prompt";
import type { Bridge, Settings, Status } from "./shared";

const operations = new Operations();
if (!app.requestSingleInstanceLock()) app.quit();
else
  app.whenReady().then(async () => {
    const file = join(app.getPath("userData"), "settings.json");
    const html = join(__dirname, "index.html");
    let { settings, warning } = await load(file);
    const win = new BrowserWindow({
      width: 1160,
      height: 790,
      minWidth: 880,
      minHeight: 660,
      autoHideMenuBar: true,
      backgroundColor: "#f6f7fc",
      webPreferences: {
        preload: join(__dirname, "preload.js"),
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });
    const execute = (id: string, text: string, revision?: Revision) =>
      operations.exclusive((signal) =>
        new Codex(settings).execute(
          revisionPrompt(prompt(settings, id, text), revision),
          signal,
        ),
      );
    const menu = popup(() => settings, operations, execute);
    try {
      menu.bind(settings.shortcut);
    } catch (e) {
      warning = (e as Error).message;
    }
    const persist = (value: Settings) =>
      operations.exclusive(async () => {
        const next = validate(value);
        menu.bind(next.shortcut);
        try {
          settings = await save(file, next);
        } catch (e) {
          menu.bind(settings.shortcut);
          throw e;
        }
        warning = undefined;
        return settings;
      });
    const detect = (path: string, login = false) =>
      operations.exclusive(async (signal): Promise<Status> => {
        try {
          return await new Codex({ ...settings, path }).check(signal, login);
        } catch (error) {
          return { state: "error", details: (error as Error).message };
        }
      });
    const api: Bridge = {
      load: async () => ({ settings, warning }),
      save: persist,
      reset: () => persist(defaults),
      check: (path) => detect(path),
      login: (path) => detect(path, true),
      execute: (id, text) => execute(id, text),
      cancel: async () => operations.cancel(),
      instructions: () =>
        shell.openExternal("https://developers.openai.com/codex/cli/"),
    };
    for (const [name, handler] of Object.entries(api)) {
      ipcMain.handle(name, (event, ...args) => {
        if (
          event.senderFrame !== win.webContents.mainFrame ||
          event.senderFrame.url !== pathToFileURL(html).href
        )
          throw Error("Accès refusé.");
        return Reflect.apply(handler, null, args);
      });
    }
    win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    win.webContents.on("will-navigate", (e) => e.preventDefault());
    win.on("close", () => {
      menu.dispose();
      operations.cancel();
    });
    app.on("second-instance", () => {
      if (win.isMinimized()) win.restore();
      win.focus();
    });
    await win.loadFile(html);
  });
app.on("window-all-closed", () => app.quit());
