import { readFile, writeFile, rename, rm } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { allowedFlags, type Settings } from "./shared";
import project from "../defaults.json";
export const defaults: Settings = validate(project as Settings);

export function shortcut(value: string) {
  if (typeof value !== "string") throw Error("Raccourci invalide.");
  if (!value.trim()) return "";
  const parts = value
    .toUpperCase()
    .split("+")
    .map((v) => v.trim());
  const key = parts.pop()!;
  const mods = ["CTRL", "ALT", "SHIFT"];
  if (
    !/^(?:[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(key) ||
    !parts.length ||
    !parts.every((v) => mods.includes(v)) ||
    new Set(parts).size !== parts.length
  )
    throw Error(
      "Utilisez Ctrl, Alt ou Shift et une lettre, un chiffre ou F1 à F12.",
    );
  return [
    ...mods
      .filter((m) => parts.includes(m))
      .map((m) => m[0] + m.slice(1).toLowerCase()),
    key,
  ].join("+");
}
export function validatePath(path: string) {
  if (
    typeof path !== "string" ||
    (path.trim() &&
      (!isAbsolute(path.trim()) ||
        !/[\\/]codex\.(exe|cmd)$/i.test(path.trim())))
  )
    throw Error(
      "Indiquez le chemin complet de codex.exe ou codex.cmd, ou laissez le champ vide.",
    );
  return path.trim();
}
export function validate(s: Settings): Settings {
  if (s?.provider !== "codex" || !Array.isArray(s.actions) || !s.actions.length)
    throw Error("Ajoutez au moins une action pour Codex.");
  if (!Number.isInteger(s.timeout) || s.timeout < 1 || s.timeout > 3600)
    throw Error("Le délai doit être un entier de 1 à 3 600 secondes.");
  if (
    typeof s.model !== "string" ||
    !/^(?:[\w][\w.:/-]*)?$/.test(s.model.trim())
  )
    throw Error("Vérifiez l’identifiant du modèle.");
  if (
    !Array.isArray(s.args) ||
    s.args.some((arg) => !allowedFlags.includes(arg)) ||
    new Set(s.args.map((a) => a.split("=")[0])).size !== s.args.length
  )
    throw Error("Choisissez des arguments autorisés, sans doublons.");
  const ids = new Set<string>();
  const actions = s.actions.map((a) => {
    if (
      typeof a?.id !== "string" ||
      !a.id ||
      ids.has(a.id) ||
      typeof a.name !== "string" ||
      !a.name.trim() ||
      typeof a.template !== "string" ||
      !a.template.includes("{{text}}")
    )
      throw Error(
        "Chaque action doit avoir un identifiant unique, un nom et un prompt avec {{text}}.",
      );
    ids.add(a.id);
    return { id: a.id, name: a.name.trim(), template: a.template };
  });
  if (!ids.has(s.defaultAction))
    throw Error("Choisissez une action par défaut.");
  const resultMode =
    s.resultMode === undefined ? project.resultMode : s.resultMode;
  if (resultMode !== "replace" && resultMode !== "review")
    throw Error("Choisissez le comportement du menu Windows.");
  return {
    provider: "codex",
    resultMode,
    shortcut: shortcut(
      s.shortcut === undefined ? project.shortcut : s.shortcut,
    ),
    path: validatePath(s.path),
    model: s.model.trim(),
    args: s.args,
    timeout: s.timeout,
    actions,
    defaultAction: s.defaultAction,
  };
}
export async function load(file: string) {
  try {
    return { settings: validate(JSON.parse(await readFile(file, "utf8"))) };
  } catch (error) {
    return {
      settings: defaults,
      warning:
        (error as NodeJS.ErrnoException).code === "ENOENT"
          ? undefined
          : "Paramètres illisibles. Les valeurs par défaut sont utilisées. Vérifiez la configuration avant d’enregistrer.",
    };
  }
}
export async function save(file: string, value: Settings) {
  const settings = validate(value);
  const tmp = file + ".tmp";
  try {
    await writeFile(tmp, JSON.stringify(settings, null, 2));
    await rename(tmp, file);
    return settings;
  } finally {
    await rm(tmp, { force: true });
  }
}
