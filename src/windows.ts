import koffi from "koffi";
import { setTimeout as delay } from "node:timers/promises";
import { clipboard } from "electron";
const user = koffi.load("user32.dll");
const foreground = user.func("uintptr_t GetForegroundWindow()");
const info = user.func("int GetGUIThreadInfo(uint32_t, _Inout_ void *)");
const thread = user.func(
  "uint32_t GetWindowThreadProcessId(uintptr_t, _Out_ uint32_t *)",
);
const className = user.func("int GetClassNameW(uintptr_t, _Out_ void *, int)");
const style = user.func("int GetWindowLongW(uintptr_t, int)");
const toScreen = user.func("int ClientToScreen(uintptr_t, _Inout_ void *)");
const key = user.func("int16_t GetAsyncKeyState(int)");
const send = user.func(
  "uintptr_t SendMessageTimeoutW(uintptr_t,uint32_t,uintptr_t,void *,uint32_t,uint32_t,_Out_ uintptr_t *)",
);
export function pressed(vk: number) {
  return (key(vk) & 0x8000) !== 0;
}
export function target() {
  const root = Number(foreground()),
    gui = Buffer.alloc(72);
  gui.writeUInt32LE(gui.length);
  if (!root || !info(0, gui) || Number(gui.readBigUInt64LE(8)) !== root) return;
  const hwnd = Number(gui.readBigUInt64LE(16)),
    pid = [0];
  const tid = thread(hwnd, pid);
  if (!hwnd || !tid || pid[0] === process.pid) return;
  const caret = Number(gui.readBigUInt64LE(48));
  const point = Buffer.alloc(8);
  point.writeInt32LE(gui.readInt32LE(56));
  point.writeInt32LE(gui.readInt32LE(68), 4);
  const anchor =
    caret && toScreen(caret, point)
      ? { x: point.readInt32LE(), y: point.readInt32LE(4) }
      : undefined;
  const buf = Buffer.alloc(512);
  const name = buf.toString("utf16le", 0, 2 * className(hwnd, buf, 256));
  return {
    hwnd,
    root,
    anchor,
    pid: pid[0],
    identity: [root, hwnd, pid[0], tid, name].join("/"),
    name,
  };
}
type Target = NonNullable<ReturnType<typeof target>>;
export type Capture = {
  text: string;
  anchor?: { x: number; y: number };
};
function message(
  handle: number,
  id: number,
  value = 0,
  buf: Buffer | null = null,
) {
  const out = [0];
  if (!send(handle, id, value, buf, 0x22, 180, out))
    throw Error("La fenêtre ne répond pas.");
  return Number(out[0]);
}
const editClass =
  /^(?:Edit|WindowsForms10\.EDIT\..+|RichEdit(?:20[AW]|50W|D2DPT|D2D)?)$/i;
export async function capture(
  t: Target,
  signal: AbortSignal,
): Promise<Capture | undefined> {
  if (
    editClass.test(t.name) &&
    (style(t.hwnd, -16) & 0x20 || message(t.hwnd, 0xd2))
  )
    return;
  const text = await copySelection(t, signal);
  if (!text?.trim()) return;
  return { text, anchor: t.anchor };
}
const sequence = user.func("uint32_t GetClipboardSequenceNumber()");
const owner = user.func("uintptr_t GetClipboardOwner()");
const sendInput = user.func("uint32_t SendInput(uint32_t, void *, int)");

// INPUT (x64) contains a KEYBDINPUT union at offset 8.
function ctrlKey(vk: number) {
  const inputs = Buffer.alloc(4 * 40);
  [0x11, vk, vk, 0x11].forEach((vk, i) => {
    inputs.writeUInt32LE(1, i * 40);
    inputs.writeUInt16LE(vk, i * 40 + 8);
    if (i >= 2) inputs.writeUInt32LE(2, i * 40 + 12);
  });
  return sendInput(4, inputs, 40) === 4;
}
async function copySelection(
  t: Target,
  signal: AbortSignal,
): Promise<string | undefined> {
  // Ctrl+C interrupts jobs in terminals.
  if (
    /ConsoleWindowClass|CASCADIA_HOSTING_WINDOW_CLASS|VirtualConsoleClass/i.test(
      t.name,
    )
  )
    return;
  const valid = () => !signal.aborted && target()?.identity === t.identity;
  for (let i = 0; [16, 17, 18, 91, 92, 67].some(pressed); i++) {
    if (i >= 80 || !valid()) return;
    await delay(15);
  }
  if (!valid()) return;
  const before = sequence();
  if (!ctrlKey(0x43)) return;
  // A failed copy must never feed the old clipboard to the provider.
  for (let i = 0; i < 60; i++) {
    await delay(20);
    if (sequence() === before) continue;
    const pid = [0];
    if (!thread(owner(), pid)) continue;
    const rootPid = [0];
    thread(t.root, rootPid);
    if (pid[0] !== t.pid && pid[0] !== rootPid[0]) return;
    const copied = sequence();
    const text = await clipboard.readText();
    if (sequence() !== copied) continue;
    if (!valid() || !text.trim() || text.length > 200000) return;
    return text;
  }
}

export async function paste(root: number) {
  if (Number(foreground()) !== root) return "changed" as const;
  if (!ctrlKey(0x56)) return "failed" as const;
  await delay(180);
  return "sent" as const;
}
