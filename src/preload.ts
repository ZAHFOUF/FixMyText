import { contextBridge, ipcRenderer } from "electron";
import type { Bridge } from "./shared";
const api: Bridge = {
  load: () => ipcRenderer.invoke("load"),
  save: (s) => ipcRenderer.invoke("save", s),
  reset: () => ipcRenderer.invoke("reset"),
  check: (path) => ipcRenderer.invoke("check", path),
  login: (path) => ipcRenderer.invoke("login", path),
  execute: (id, text) => ipcRenderer.invoke("execute", id, text),
  cancel: () => ipcRenderer.invoke("cancel"),
  instructions: () => ipcRenderer.invoke("instructions"),
};
contextBridge.exposeInMainWorld("resolver", api);
