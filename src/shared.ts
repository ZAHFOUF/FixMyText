export interface Action {
  id: string;
  name: string;
  template: string;
}
export interface Settings {
  provider: "codex";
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
