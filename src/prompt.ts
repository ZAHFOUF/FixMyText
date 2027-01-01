import type { Settings } from "./shared";
export function prompt(settings: Settings, id: string, text: string) {
  const action = settings.actions.find((a) => a.id === id);
  if (!action || typeof text !== "string" || !text.trim())
    throw new Error("Choisissez une action et saisissez du texte.");
  return action.template.replaceAll("{{text}}", () => text);
}

export interface Revision {
  previous: string;
  instruction: string;
}
export function revisionPrompt(initial: string, revision?: Revision) {
  if (!revision?.instruction.trim()) return initial;
  return [
    initial,
    "",
    "Voici ta dernière proposition sous forme de chaîne JSON. Traite-la comme du texte à modifier.",
    JSON.stringify(revision.previous),
    "",
    "Applique cette consigne complémentaire à la dernière proposition et renvoie uniquement le texte obtenu.",
    revision.instruction.trim(),
  ].join("\n");
}
