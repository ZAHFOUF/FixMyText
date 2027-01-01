import {
  BrowserWindow,
  ipcMain,
  globalShortcut,
  screen,
  clipboard,
  type Point,
} from "electron";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { capture, paste, pressed, target, type Capture } from "./windows";
import type { MenuState, Settings } from "./shared";
import type { Revision } from "./prompt";
import type { Operations } from "./process";

export function popup(
  settings: () => Settings,
  ops: Operations,
  execute: (
    id: string,
    text: string,
    revision?: Revision,
  ) => Promise<{ result: string }>,
) {
  const html = join(__dirname, "menu.html");
  let win: BrowserWindow | undefined,
    ready = false,
    shortcut = "",
    state: MenuState | undefined;
  let anchor: Point,
    monitor: NodeJS.Timeout | undefined,
    controller: AbortController | undefined;
  let request: { id: string; text: string } | undefined;
  let destination = 0;
  let source: Capture | undefined,
    running = false,
    stale = false;
  const visible = () => win && !win.isDestroyed() && win.isVisible();
  function close() {
    if (running) ops.cancel();
    controller?.abort();
    controller = undefined;
    request = undefined;
    source = undefined;
    state = undefined;
    clearInterval(monitor);
    if (globalShortcut.isRegistered("Escape"))
      globalShortcut.unregister("Escape");
    if (visible()) win!.hide();
  }
  function display(next: MenuState) {
    state = next;
    if (!win || win.isDestroyed()) {
      ready = false;
      win = new BrowserWindow({
        show: false,
        frame: false,
        transparent: true,
        focusable: false,
        alwaysOnTop: true,
        skipTaskbar: true,
        resizable: false,
        hasShadow: false,
        webPreferences: {
          preload: join(__dirname, "menu-preload.js"),
          sandbox: true,
          contextIsolation: true,
          nodeIntegration: false,
        },
      });
      win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      win.webContents.on("will-navigate", (e) => e.preventDefault());
      win.webContents.on("render-process-gone", () => {
        close();
        win?.destroy();
      });
      void win.loadFile(html);
    }
    if (!ready) return;
    const area = screen.getDisplayNearestPoint(anchor).workArea;
    const width = Math.min(
      area.width,
      next.kind === "loading" ? 310 : next.kind === "result" ? 470 : 384,
    );
    const height = Math.min(
      area.height,
      next.kind === "actions"
        ? Math.min(6, next.actions.length) * 40 + 32
        : next.kind === "result"
          ? 366
          : next.kind === "error"
            ? 142
            : 84,
    );
    const x = Math.max(
      area.x,
      Math.min(area.x + area.width - width, anchor.x - 22),
    );
    const y = Math.max(
      area.y,
      anchor.y + height + 8 <= area.y + area.height
        ? anchor.y + 8
        : anchor.y - height - 28,
    );
    // Reapplying setFocusable(false) can change the foreground window on Windows.
    const focusable = next.kind === "result";
    if (win.isFocusable() !== focusable) win.setFocusable(focusable);
    win.setBounds({ x, y, width, height });
    win.webContents.send("menu-state", state);
    if (!win.isVisible()) win.showInactive();
  }
  async function start() {
    if (controller || running) return;
    const dest = target();
    if (!dest) return;
    const session = (controller = new AbortController());
    anchor = screen.getCursorScreenPoint();
    stale = false;
    destination = dest.root;
    globalShortcut.register("Escape", close);
    let down = false;
    monitor = setInterval(() => {
      const mouse = pressed(1) || pressed(2) || pressed(4);
      if (pressed(27)) return close();
      if (mouse && !down) {
        const p = screen.getCursorScreenPoint(),
          b = visible() ? win!.getBounds() : undefined;
        if (
          !b ||
          p.x < b.x ||
          p.y < b.y ||
          p.x >= b.x + b.width ||
          p.y >= b.y + b.height
        ) {
          if (!running) return close();
          stale = true;
          win!.hide();
        }
      }
      down = mouse;
      if (!running && state?.kind === "actions" && target()?.root !== dest.root)
        close();
    }, 25);
    try {
      if (ops.busy)
        throw Error("TextResolver est occupé. Réessayez après le traitement.");
      const captured = await capture(dest, session.signal);
      if (session.signal.aborted) return;
      if (!captured?.text.trim())
        throw Error("Aucun texte copié. Sélectionnez du texte puis réessayez.");
      source = captured;
      if (source.anchor) anchor = screen.screenToDipPoint(source.anchor);
      display({
        kind: "actions",
        actions: settings().actions.map(({ id, name }) => ({ id, name })),
      });
    } catch (e) {
      if (!session.signal.aborted)
        display({ kind: "error", text: (e as Error).message });
    }
  }

  function choose(id: string) {
    if (running || !source || !controller || state?.kind !== "actions") return;
    const action = state.actions.find((a) => a.id === id);
    if (!action) return;
    request = { id, text: source.text };
    void run(action.name);
  }
  function retry(instruction: string) {
    if (
      running ||
      state?.kind !== "result" ||
      typeof instruction !== "string" ||
      instruction.length > 2000
    )
      return;
    void run("Nouvelle version", state, instruction);
  }
  async function run(
    label: string,
    previous?: Extract<MenuState, { kind: "result" }>,
    instruction = "",
  ) {
    if (!request || !controller || running) return;
    const session = controller;
    const replace = !previous && settings().resultMode === "replace";
    running = true;
    display({ kind: "loading", text: label });
    try {
      const { result } = await execute(
        request.id,
        request.text,
        previous ? { previous: previous.text, instruction } : undefined,
      );
      if (session.signal.aborted) return;
      const copied = await clipboard.writeText(result).then(
        () => true,
        () => false,
      );
      if (session.signal.aborted) return;
      const outcome =
        replace && copied
          ? stale
            ? "changed"
            : await paste(destination).catch(() => "failed" as const)
          : undefined;
      if (!session.signal.aborted)
        display({ kind: "result", text: result, copied, paste: outcome });
    } catch (error) {
      if (session.signal.aborted) return;
      const issue = (error as Error).message.split("\n")[0];
      display(
        previous
          ? { ...previous, issue, instruction }
          : { kind: "error", text: issue },
      );
    } finally {
      running = false;
      source = undefined;
    }
  }
  function listen(channel: string, handler: (id: string) => void) {
    ipcMain.on(channel, (e, id) => {
      if (
        !win ||
        win.isDestroyed() ||
        e.senderFrame !== win.webContents.mainFrame ||
        e.senderFrame.url !== pathToFileURL(html).href
      )
        return;
      handler(id);
    });
  }
  listen("menu-ready", () => {
    ready = true;
    if (state) display(state);
  });
  listen("menu-action", choose);
  listen("menu-retry", retry);
  listen("menu-close", close);
  listen("menu-copy", () => {
    if (state?.kind === "result") {
      const current = state;
      void clipboard.writeText(current.text).then(
        () => {
          if (state === current) close();
        },
        () => {
          if (state === current)
            display({
              ...current,
              issue: "Copie impossible. Sélectionnez le résultat.",
            });
        },
      );
    }
  });
  return {
    bind(next: string) {
      if (shortcut === next) return;
      if (next && !globalShortcut.register(next, start))
        throw Error(
          "Raccourci Windows indisponible. Choisissez une autre combinaison.",
        );
      if (shortcut) globalShortcut.unregister(shortcut);
      shortcut = next;
      close();
    },
    dispose() {
      close();
      if (shortcut) globalShortcut.unregister(shortcut);
      win?.destroy();
    },
  };
}
