import { contextBridge, ipcRenderer } from "electron";
import type { MenuBridge } from "./shared";
const api: MenuBridge = {
  listen: (fn) => {
    ipcRenderer.on("menu-state", (_, state) => fn(state));
    ipcRenderer.send("menu-ready");
  },
  retry: (instruction) => ipcRenderer.send("menu-retry", instruction),
  choose: (id) => ipcRenderer.send("menu-action", id),
  copy: () => ipcRenderer.send("menu-copy"),
  close: () => ipcRenderer.send("menu-close"),
};
contextBridge.exposeInMainWorld("menu", api);
