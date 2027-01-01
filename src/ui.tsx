import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Settings2,
  TextCursorInput,
  Copy,
  Check,
  LoaderCircle,
  Trash2,
  Sparkles,
  Terminal,
  ChevronDown,
  Square,
  ExternalLink,
  RefreshCw,
  Plus,
  RotateCcw,
  ArrowRight,
  FileText,
  WandSparkles,
  Save,
  Layers,
  ChevronRight,
} from "lucide-react";
import {
  allowedFlags,
  type Bridge,
  type Settings,
  type Status,
  type Action,
} from "./shared";
import "./ui.css";
const api = (window as unknown as { resolver: Bridge }).resolver;
const labels = {
  ready: "Codex prêt",
  missing: "Codex absent",
  error: "Erreur de configuration",
  login: "Connexion requise",
};
const message = (error: unknown) =>
  String(error).replace(
    /^Error: Error invoking remote method '[^']+': Error: /,
    "",
  );
function Details({ value }: { value: string }) {
  return value ? (
    <details>
      <summary>Diagnostics</summary>
      <pre>{value}</pre>
    </details>
  ) : null;
}
function App() {
  const [settings, setSettings] = useState<Settings>();
  const [draft, setDraft] = useState<Settings>();
  const [config, setConfig] = useState(false);
  const [status, setStatus] = useState<Status>();
  const [test, setTest] = useState<Status>();
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [action, setAction] = useState("");
  const [edit, setEdit] = useState("");
  const [input, setInput] = useState("");
  const [result, setResult] = useState("");
  const [diagnostics, setDiagnostics] = useState("");
  const [copied, setCopied] = useState(false);
  const [phase, setPhase] = useState("Prêt");
  function accept(value: Settings) {
    setSettings(value);
    setDraft(value);
    setAction(value.defaultAction);
    setEdit(value.defaultAction);
  }
  async function check(path: string, login = false, current = false) {
    setBusy(login ? "Connexion dans le navigateur…" : "Détection de Codex…");
    try {
      const info = await (login ? api.login(path) : api.check(path));
      setTest(info);
      if (current || path === settings?.path) setStatus(info);
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy("");
    }
  }
  useEffect(() => {
    api
      .load()
      .then(({ settings, warning }) => {
        accept(settings);
        setError(warning || "");
        void check(settings.path, false, true);
      })
      .catch((e) => setError(message(e)));
  }, []);
  if (!settings || !draft)
    return <main>{error || "Ouverture de TextResolver…"}</main>;
  const selected = draft.actions.find((a) => a.id === edit)!;
  function change(patch: Partial<Settings>) {
    setDraft({ ...draft!, ...patch });
    setNotice("");
    setError("");
    if ("path" in patch) setTest(undefined);
  }
  function updateAction(patch: Partial<Action>) {
    change({
      actions: draft!.actions.map((a) =>
        a.id === edit ? { ...a, ...patch } : a,
      ),
    });
  }
  async function persist(reset = false) {
    if (
      reset &&
      !confirm(
        "Restaurer les valeurs par défaut et supprimer vos personnalisations ?",
      )
    )
      return;
    setBusy("Enregistrement…");
    setError("");
    setNotice("");
    try {
      const value = reset ? await api.reset() : await api.save(draft!);
      accept(value);
      setNotice(
        reset ? "Valeurs par défaut restaurées." : "Configuration enregistrée.",
      );
      await check(value.path, false, true);
    } catch (e) {
      setError(message(e));
      setBusy("");
    }
  }
  function clear() {
    setResult("");
    setCopied(false);
    setDiagnostics("");
    setPhase("Prêt");
    setError("");
  }
  async function execute() {
    clear();
    setBusy("Traitement en cours…");
    setPhase("Traitement en cours…");
    try {
      const response = await api.execute(action, input);
      setResult(response.result);
      setDiagnostics(response.diagnostics);
      setPhase("Terminé");
    } catch (e) {
      const [first, ...rest] = message(e).split("\n");
      setDiagnostics(rest.join("\n"));
      if (first.includes("annulée")) setPhase("Annulé");
      else {
        setError(first);
        setPhase("Erreur");
      }
    } finally {
      setBusy("");
    }
  }
  const info = config ? test : status;
  const running = busy === "Traitement en cours…";
  const disabled = !!busy;
  const cancel = (
    <button disabled={!disabled} onClick={() => api.cancel()}>
      <Square />
      Annuler
    </button>
  );
  const connection = (
    <div className="connection">
      <div className="row">
        <strong>{info ? labels[info.state] : "Codex CLI"}</strong>
        {info?.state === "login" && (
          <button
            className="primary"
            disabled={disabled}
            onClick={() => check(draft.path, true)}
          >
            Se connecter
          </button>
        )}
        <button disabled={disabled} onClick={() => check(draft.path)}>
          <RefreshCw />
          Tester la connexion
        </button>
        <button onClick={() => api.instructions()}>
          Installation
          <ExternalLink />
        </button>
        {busy && cancel}
      </div>
      {busy && <p>{busy}</p>}
      {info && (
        <p>
          {info.state === "ready" ? info.details.split("\n")[0] : info.details}
        </p>
      )}
    </div>
  );
  const pathField = (
    <label>
      Chemin de Codex
      <input
        placeholder="Détection automatique dans le PATH"
        value={draft.path}
        onChange={(e) => change({ path: e.target.value })}
      />
    </label>
  );
  return (
    <>
      <header>
        <div className="brand">
          <span className="logo">
            T<Sparkles />
          </span>
          TextResolver
        </div>
        <nav>
          <button
            disabled={disabled}
            className={!config ? "active" : ""}
            onClick={() => {
              setConfig(false);
              setError("");
              setNotice("");
            }}
          >
            <TextCursorInput />
            Text Resolver
          </button>
          <button
            disabled={disabled}
            className={config ? "active" : ""}
            onClick={() => {
              setConfig(true);
              setError("");
            }}
          >
            <Settings2 />
            Configuration
          </button>
        </nav>
        <span className={"badge " + status?.state}>
          <i />
          {status ? labels[status.state] : "Détection…"}
        </span>
      </header>
      <main>
        {error && (
          <div role="alert">
            {error}{" "}
            {!config && (
              <button disabled={disabled} onClick={() => setConfig(true)}>
                Configuration
                <ChevronRight />
              </button>
            )}
          </div>
        )}
        {!config ? (
          <>
            {status && status.state !== "ready" && (
              <section className="recovery">
                {pathField}
                <div className="row">
                  <button disabled={disabled} onClick={() => persist()}>
                    Enregistrer et détecter
                  </button>
                  <button
                    disabled={disabled}
                    onClick={() => change({ path: "" })}
                  >
                    Détection automatique
                  </button>
                </div>
                {connection}
              </section>
            )}
            <div className="toolbar row">
              <div className="pick">
                <WandSparkles />
                <select
                  aria-label="Action"
                  value={action}
                  disabled={disabled}
                  onChange={(e) => {
                    setAction(e.target.value);
                    clear();
                  }}
                >
                  {settings.actions.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
                <ChevronDown />
              </div>
              <div className="meta">
                <Terminal />
                Codex CLI
              </div>
              <div className="meta" title={settings.model}>
                <Layers />
                {settings.model || "Modèle par défaut"}
              </div>
              <div className="spacer" />
              {running && cancel}
              <button
                className="primary run"
                disabled={
                  !input.trim() || disabled || status?.state !== "ready"
                }
                onClick={execute}
              >
                {running ? <LoaderCircle className="spin" /> : <Sparkles />}
                Exécuter
              </button>
            </div>
            <div className="workspace">
              <section>
                <div className="row heading">
                  <FileText />
                  Texte source
                  <div className="spacer" />
                  <button
                    className="quiet"
                    title="Effacer le texte"
                    disabled={!input || disabled}
                    onClick={() => {
                      setInput("");
                      clear();
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
                <textarea
                  aria-label="Texte source"
                  autoFocus
                  readOnly={running}
                  placeholder="Saisissez ou collez votre texte ici…"
                  value={input}
                  onChange={(e) => {
                    setInput(e.target.value);
                    clear();
                  }}
                />
                <div className="count">
                  {input.length} caractère{input.length > 1 ? "s" : ""}
                </div>
              </section>
              <div className="arrow">
                <ArrowRight />
              </div>
              <section className="result">
                <div className="row heading">
                  <Sparkles />
                  Résultat
                  <div className="spacer" />
                  <button
                    disabled={!result}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(result);
                        setCopied(true);
                        setTimeout(() => setCopied(false), 2000);
                      } catch {
                        setError(
                          "Copie impossible. Sélectionnez le résultat puis utilisez Ctrl+C.",
                        );
                      }
                    }}
                  >
                    {copied ? <Check /> : <Copy />}
                    {copied ? "Copié" : "Copier"}
                  </button>
                </div>
                {result ? (
                  <textarea readOnly aria-label="Résultat" value={result} />
                ) : (
                  <div className="empty">
                    <div className="paper">
                      {running ? (
                        <LoaderCircle className="spin" />
                      ) : (
                        <>
                          <span />
                          <span />
                          <span />
                          <Sparkles />
                        </>
                      )}
                    </div>
                    {running ? busy : "Votre résultat apparaîtra ici"}
                  </div>
                )}
                <div className="count">
                  {result.length} caractère{result.length > 1 ? "s" : ""}
                </div>
              </section>
            </div>
            <footer>
              <span role="status">
                <i />
                {busy || phase}
              </span>
              <Details value={diagnostics} />
              {!running && cancel}
            </footer>
          </>
        ) : (
          <>
            <div className="row top">
              <h1>Configuration</h1>
              <div className="spacer" />
              <small role="status">
                {notice ||
                  (settings !== draft ? "Modifications non enregistrées" : "")}
              </small>
              <button disabled={disabled} onClick={() => persist(true)}>
                <RotateCcw />
                Restaurer les valeurs par défaut
              </button>
              <button
                disabled={disabled}
                className="primary"
                onClick={() => persist()}
              >
                <Save />
                Enregistrer
              </button>
            </div>
            <fieldset disabled={disabled}>
              <section>
                <h2>
                  <Terminal />
                  Codex CLI
                </h2>
                {pathField}
                <label>
                  Raccourci Windows
                  <input
                    placeholder="Désactivé"
                    value={draft.shortcut}
                    onChange={(e) => change({ shortcut: e.target.value })}
                  />
                </label>
                <small>
                  Combinez Ctrl, Alt ou Shift avec une lettre, un chiffre ou F1
                  à F12. Videz le champ pour désactiver le menu.
                </small>
                <label>
                  Après une action du menu Windows
                  <select
                    value={draft.resultMode}
                    onChange={(e) =>
                      change({
                        resultMode:
                          e.target.value === "replace" ? "replace" : "review",
                      })
                    }
                  >
                    <option value="replace">Remplacement automatique</option>
                    <option value="review">
                      Afficher le résultat et affiner
                    </option>
                  </select>
                </label>
                <small>
                  {draft.resultMode === "replace"
                    ? "Ctrl + V est envoyé directement. Gardez la sélection et la fenêtre actives pendant le traitement."
                    : "Le texte d’origine reste intact. Copiez le résultat ou relancez avec une consigne."}
                </small>
                <div className="fields">
                  <label>
                    Modèle
                    <input
                      placeholder="Par défaut du provider"
                      value={draft.model}
                      onChange={(e) => change({ model: e.target.value })}
                    />
                  </label>
                  <label>
                    Délai maximal (s)
                    <input
                      type="number"
                      min="1"
                      max="3600"
                      value={draft.timeout || ""}
                      onChange={(e) =>
                        change({ timeout: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
                <label>
                  Arguments supplémentaires (un par ligne)
                  <textarea
                    rows={3}
                    value={draft.args.join("\n")}
                    placeholder="--strict-config"
                    onChange={(e) =>
                      change({
                        args: e.target.value ? e.target.value.split("\n") : [],
                      })
                    }
                  />
                </label>
                <small>Options acceptées — {allowedFlags.join(", ")}</small>
              </section>
              <section>
                <h2>
                  <WandSparkles />
                  Actions
                </h2>
                <label>
                  Action par défaut
                  <select
                    value={draft.defaultAction}
                    onChange={(e) => change({ defaultAction: e.target.value })}
                  >
                    {draft.actions.map((a) => (
                      <option value={a.id} key={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="row">
                  <label className="stretch">
                    Action à modifier
                    <select
                      value={edit}
                      onChange={(e) => setEdit(e.target.value)}
                    >
                      {draft.actions.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name || "Sans nom"}
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    title="Ajouter une action"
                    onClick={() => {
                      const id = crypto.randomUUID();
                      change({
                        actions: [
                          ...draft.actions,
                          { id, name: "Nouvelle action", template: "{{text}}" },
                        ],
                      });
                      setEdit(id);
                    }}
                  >
                    <Plus />
                  </button>
                  <button
                    title="Supprimer cette action"
                    disabled={draft.actions.length <= 1}
                    onClick={() => {
                      if (!confirm("Supprimer cette action ?")) return;
                      const actions = draft.actions.filter(
                        (a) => a.id !== edit,
                      );
                      change({
                        actions,
                        defaultAction:
                          edit === draft.defaultAction
                            ? actions[0].id
                            : draft.defaultAction,
                      });
                      setEdit(actions[0].id);
                    }}
                  >
                    <Trash2 />
                  </button>
                </div>
                <label>
                  Nom affiché
                  <input
                    value={selected.name}
                    onChange={(e) => updateAction({ name: e.target.value })}
                  />
                </label>
                <label>
                  Prompt · {"{{text}}"} requis
                  <textarea
                    rows={7}
                    value={selected.template}
                    onChange={(e) => updateAction({ template: e.target.value })}
                  />
                </label>
              </section>
            </fieldset>
            {connection}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
