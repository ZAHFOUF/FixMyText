export interface Action {
  id: string;
  name: string;
  template: string;
}
export interface Settings {
  provider: "codex";
  shortcut: string;
  resultMode: "replace" | "review";
  path: string;
  args: string[];
  model: string;
  timeout: number;
  actions: Action[];
  defaultAction: string;
}
export interface Status {
  state: "missing" | "ready" | "login" | "error";
  details: string;
}
export interface Bridge {
  load(): Promise<{ settings: Settings; warning?: string }>;
  save(settings: Settings): Promise<Settings>;
  reset(): Promise<Settings>;
  check(path: string): Promise<Status>;
  login(path: string): Promise<Status>;
  execute(
    actionId: string,
    text: string,
  ): Promise<{ result: string; diagnostics: string }>;
  cancel(): Promise<void>;
  instructions(): Promise<void>;
}
export const allowedFlags = [
  "--strict-config",
  "--ignore-user-config",
  "--json",
  "--color=never",
  "--color=auto",
];

export type MenuState =
  | { kind: "actions"; actions: Pick<Action, "id" | "name">[] }
  | { kind: "loading" | "error"; text: string }
  | {
      kind: "result";
      text: string;
      copied: boolean;
      paste?: "sent" | "changed" | "failed";
      issue?: string;
      instruction?: string;
    };
export interface MenuBridge {
  listen: (fn: (state: MenuState) => void) => void;
  retry: (instruction: string) => void;
  choose: (id: string) => void;
  close: () => void;
  copy: () => void;
}
