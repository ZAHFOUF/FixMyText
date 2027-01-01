import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { delimiter, dirname, isAbsolute, join } from "node:path";
import { tmpdir } from "node:os";
import type { Settings, Status } from "./shared";
import { run, type Command } from "./process";
import { validatePath } from "./config";

export interface Provider {
  checkAvailability(signal: AbortSignal): Promise<Status>;
  checkAuthentication(signal: AbortSignal): Promise<Status>;
  execute(
    prompt: string,
    signal: AbortSignal,
  ): Promise<{ result: string; diagnostics: string }>;
}
export function locate(
  path: string,
  envPath = process.env.PATH ?? "",
): Command | undefined {
  const dirs = envPath
    .split(delimiter)
    .map((d) => d.replace(/^"|"$/g, ""))
    .filter(isAbsolute);
  const find = (file: string) =>
    dirs.map((dir) => join(dir, file)).find((p) => existsSync(p));
  const file = validatePath(path) || find("codex.exe") || find("codex.cmd");
  if (!file || !existsSync(file)) return;
  if (/\.exe$/i.test(file)) return { file, prefix: [] };
  // Resolve the npm installation directly. Never interpret batch code.
  const js = join(
    dirname(file),
    "node_modules",
    "@openai",
    "codex",
    "bin",
    "codex.js",
  );
  const localNode = join(dirname(file), "node.exe");
  const node = existsSync(localNode) ? localNode : find("node.exe");
  if (!node || !existsSync(js))
    throw Error(
      "Wrapper .cmd non reconnu. Sélectionnez codex.exe ou vérifiez l’installation npm et Node.js.",
    );
  return { file: node, prefix: [js] };
}
export class Codex implements Provider {
  constructor(
    private settings: Settings,
    private command = locate(settings.path),
  ) {}
  async checkAvailability(signal: AbortSignal): Promise<Status> {
    if (!this.command)
      return {
        state: "missing",
        details:
          "Codex est introuvable. Vérifiez le chemin ou installez Codex CLI.",
      };
    const { code, stdout, stderr } = await run(
      this.command,
      ["--version"],
      tmpdir(),
      signal,
    );
    if (code !== 0 || !/codex/i.test(stdout + stderr))
      return {
        state: "error",
        details: stderr || stdout || "Exécutable Codex invalide.",
      };
    return { state: "ready", details: stdout.trim() };
  }
  async checkAuthentication(signal: AbortSignal): Promise<Status> {
    const { code, stdout, stderr } = await run(
      this.command!,
      ["login", "status"],
      tmpdir(),
      signal,
    );
    const details = (stderr + stdout).trim();
    if (code === 0) return { state: "ready", details };
    if (/not logged in|not authenticated|please log in/i.test(details))
      return { state: "login", details };
    if (
      /unrecognized subcommand.*status|unexpected argument.*status/i.test(
        details,
      )
    )
      return {
        state: "ready",
        details: "État de connexion non vérifiable avec cette version.",
      };
    return {
      state: "error",
      details: details || "Impossible de vérifier la connexion.",
    };
  }
  async check(signal: AbortSignal, login = false): Promise<Status> {
    const version = await this.checkAvailability(signal);
    if (version.state !== "ready") return version;
    if (login) {
      const r = await run(this.command!, ["login"], tmpdir(), signal, 300000);
      if (r.code !== 0)
        throw Error(
          "Connexion interrompue. Lancez codex login dans un terminal puis relancez le test.",
        );
    }
    const status = await this.checkAuthentication(signal);
    return { ...status, details: version.details + "\n" + status.details };
  }
  async execute(prompt: string, signal: AbortSignal) {
    if (!this.command)
      throw Error("Codex introuvable. Vérifiez le chemin dans Configuration.");
    const dir = await mkdtemp(join(tmpdir(), "TextResolver-"));
    try {
      const output = join(dir, "answer.txt");
      const { args, model, timeout } = this.settings;
      const flags = [
        "exec",
        "--ephemeral",
        "--skip-git-repo-check",
        "--sandbox",
        "read-only",
        "-o",
        output,
        ...args,
      ];
      if (model) flags.push("--model", model);
      const { code, stderr } = await run(
        this.command,
        [...flags, "-"],
        dir,
        signal,
        timeout * 1000,
        prompt,
      );
      if (code !== 0)
        throw Error(
          "Codex a échoué. Vérifiez la connexion, les arguments et le modèle.\n" +
            stderr,
        );
      const result = await readFile(output, "utf8").catch(() => undefined);
      if (!result?.trim())
        throw Error(
          "Réponse vide. Vérifiez le modèle et réessayez.\n" + stderr,
        );
      return { result, diagnostics: stderr };
    } finally {
      await rm(dir, { recursive: true, force: true, maxRetries: 3 });
    }
  }
}
