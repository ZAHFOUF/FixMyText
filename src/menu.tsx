import { createRoot } from "react-dom/client";
import {
  Sparkles,
  CheckCheck,
  CircleCheck,
  Languages,
  BriefcaseBusiness,
  PenLine,
  ChevronRight,
  Copy,
  RotateCw,
  X,
  LoaderCircle,
  TriangleAlert,
  WandSparkles,
} from "lucide-react";
import type { MenuBridge, MenuState } from "./shared";
import "./menu.css";
const menu = (window as unknown as { menu: MenuBridge }).menu;
const icons = new Map([
  ["grammar", CheckCheck],
  ["rewrite", PenLine],
  ["business", BriefcaseBusiness],
  ["english", Languages],
]);
function Panel({ state }: { state: MenuState }) {
  const outcome = state.kind === "result" ? state.paste : undefined;
  return (
    <main>
      <aside>
        <span className="logo">
          T<Sparkles />
        </span>
      </aside>
      <div className="body">
        {state.kind === "actions" ? (
          <nav>
            {state.actions.map(({ id, name }) => {
              const Icon = icons.get(id) ?? WandSparkles;
              return (
                <button key={id} onClick={() => menu.choose(id)} title={name}>
                  <Icon />
                  <span>{name}</span>
                  <ChevronRight />
                </button>
              );
            })}
          </nav>
        ) : state.kind === "loading" ? (
          <div className="progress">
            <LoaderCircle />
            <span>{state.text}…</span>
          </div>
        ) : (
          <>
            <strong>
              {state.kind === "error" ? (
                <>
                  <TriangleAlert />
                  Action impossible
                </>
              ) : outcome === "sent" ? (
                <span className="success">
                  <CircleCheck />
                  Collage envoyé
                </span>
              ) : state.kind === "result" && state.copied ? (
                "Résultat copié"
              ) : (
                "Résultat à copier"
              )}
            </strong>
            {state.kind === "result" && (
              <small>
                {outcome === "sent"
                  ? "Ctrl + V envoyé à l’éditeur."
                  : outcome === "changed"
                    ? "Fenêtre quittée. Le résultat est prêt à coller."
                    : outcome === "failed"
                      ? "Windows a refusé Ctrl + V. Collez le résultat manuellement."
                      : state.copied
                        ? "Ctrl + V pour coller le résultat."
                        : "Copiez le texte ou demandez une autre version."}
              </small>
            )}
            <p>{state.text}</p>
            {state.kind === "result" && (
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  menu.retry(
                    String(
                      new FormData(event.currentTarget).get("instruction") ??
                        "",
                    ),
                  );
                }}
              >
                {state.issue && (
                  <small role="alert" title={state.issue}>
                    {state.issue}
                  </small>
                )}
                <label>
                  Consigne complémentaire <small>(facultatif)</small>
                  <textarea
                    name="instruction"
                    defaultValue={state.instruction}
                    rows={2}
                    maxLength={2000}
                    placeholder="Ex. Plus court, en gardant le ton amical"
                    onKeyDown={(e) => {
                      if (e.ctrlKey && e.key === "Enter")
                        e.currentTarget.form?.requestSubmit();
                    }}
                  />
                </label>
                <div className="buttons">
                  <button
                    type="submit"
                    title="Relancer avec la consigne ou réexécuter la demande initiale"
                  >
                    <RotateCw />
                    Relancer
                  </button>
                  <button
                    type="button"
                    className="copy"
                    onClick={() => menu.copy()}
                  >
                    <Copy />
                    Copier
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
      <button
        className="close"
        title="Fermer (Échap)"
        aria-label="Fermer"
        onClick={() => menu.close()}
      >
        <X />
      </button>
    </main>
  );
}
const root = createRoot(document.getElementById("root")!);
menu.listen((state) => root.render(<Panel state={state} />));
