import type { Settings } from "./shared";
export function prompt(settings: Settings, id: string, text: string) {
  const action = settings.actions.find((a) => a.id === id);
  if (!action || typeof text !== "string" || !text.trim())
    throw new Error("Choisissez une action et saisissez du texte.");
  return action.template.replaceAll("{{text}}", () => text);
}
