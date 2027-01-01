import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults, load, save, validate } from "../src/config";
import { locate, Codex } from "../src/codex";
import { prompt, revisionPrompt } from "../src/prompt";
import { Operations } from "../src/process";

test("persistance, validation et fichier illisible", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "tr-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "settings.json");
  const value = {
    ...defaults,
    model: "example",
    timeout: 23,
    args: ["--strict-config"],
    defaultAction: "rewrite",
  };
  await save(file, value);
  assert.deepEqual((await load(file)).settings, value);
  assert.throws(() =>
    validate({
      ...defaults,
      args: ["--dangerously-bypass-approvals-and-sandbox"],
    }),
  );
  assert.throws(() =>
    validate({
      ...defaults,
      actions: [{ ...defaults.actions[0], template: "texte" }],
    }),
  );
  await writeFile(file, "{}");
  assert.ok((await load(file)).warning);
});
test("prompt littéral et multiligne", () => {
  const text = 'é $& $$ %PATH% " & |\n{{text}}';
  assert.equal(
    prompt(defaults, "grammar", text),
    defaults.actions[0].template.split("{{text}}")[0] + text,
  );
});
test("wrapper npm résolu sans interpréter le batch", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "tr-test-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const path = join(dir, "codex.cmd");
  await writeFile(path, "");
  assert.throws(() => locate(path, ""));
  const bin = join(dir, "node_modules", "@openai", "codex", "bin");
  await mkdir(bin, { recursive: true });
  await writeFile(join(bin, "codex.js"), "");
  await writeFile(join(dir, "node.exe"), "");
  assert.deepEqual(locate(path, ""), {
    file: join(dir, "node.exe"),
    prefix: [join(bin, "codex.js")],
  });
});
function fixture(mode: string, model = "") {
  const js = `
 const args=process.argv.slice(2)
 if(args[0]==='--version'){console.log('codex-cli 1')}
 else if(args[0]==='login'){ console.error('Not logged in'); process.exit(1) }
 else if(process.argv[1]==='error'){console.error('test diagnostic');process.exit(2)}
 else if(process.argv[1]==='hang'){setInterval(()=>{},1000)}
 else{
 const text=require('fs').readFileSync(0,'utf8')
 require('fs').writeFileSync(args[args.indexOf('-o')+1],JSON.stringify({args,text}))
 console.log('noise');console.error('separate')
 }`;
  return new Codex(
    { ...defaults, model, timeout: mode === "hang" ? 1 : 10 },
    { file: process.execPath, prefix: ["-e", js, "--", mode] },
  );
}
const signal = new AbortController().signal;
test("absent et déconnecté", async () => {
  const absent = new Codex({
    ...defaults,
    path: join(tmpdir(), "tr-does-not-exist", "codex.exe"),
  });
  assert.equal((await absent.check(signal)).state, "missing");
  assert.equal((await fixture("login").check(signal)).state, "login");
});
test("entrée standard, réponse finale seule et option modèle", async () => {
  for (const model of ["", "custom"]) {
    const text = 'À vérifier $&\n& | "';
    const { result, diagnostics } = await fixture("ok", model).execute(
      text,
      signal,
    );
    const reply = JSON.parse(result);
    assert.equal(reply.text, text);
    assert.equal(reply.args.includes("--model"), !!model);
    assert.ok(!reply.args.includes(text));
    assert.equal(reply.args.at(-1), "-");
    assert.equal(diagnostics.trim(), "separate");
  }
});
test("erreur et délai", async () => {
  await assert.rejects(
    fixture("error").execute("texte", signal),
    /test diagnostic/,
  );
  await assert.rejects(
    fixture("hang").execute("texte", signal),
    /Délai dépassé/,
  );
});
test("annulation et exclusion mutuelle", async () => {
  const ops = new Operations();
  const task = ops.exclusive((s) => fixture("hang").execute("texte", s));
  await assert.rejects(
    ops.exclusive(async () => 0),
    /déjà en cours/,
  );
  setTimeout(() => ops.cancel(), 150);
  await assert.rejects(task, /annulée/);
  assert.equal(await ops.exclusive(async () => 1), 1);
});

test("migration du raccourci et conservation des actions personnalisées", async (t) => {
  const dir = await mkdtemp(join(tmpdir(), "tr-migrate-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = join(dir, "settings.json");
  const { shortcut, ...legacy } = defaults;
  legacy.actions = [
    { id: "custom", name: "Français", template: "En français : {{text}}" },
  ];
  legacy.defaultAction = "custom";
  await writeFile(file, JSON.stringify(legacy));
  const { settings, warning } = await load(file);
  assert.equal(warning, undefined);
  assert.deepEqual(settings, { ...legacy, shortcut });
  assert.equal(prompt(settings, "custom", "essai"), "En français : essai");
  await save(file, { ...settings, shortcut: "alt + ctrl + f8" });
  assert.equal((await load(file)).settings.shortcut, "Ctrl+Alt+F8");
  assert.equal(validate({ ...settings, shortcut: "" }).shortcut, "");
  for (const bad of [
    "R",
    "Ctrl+Ctrl+R",
    "Ctrl+",
    "Ctrl+F13",
    "Ctrl+Alt+Delete",
  ])
    assert.throws(() => validate({ ...settings, shortcut: bad }));
});

test("mode de résultat et consigne complémentaire", () => {
  const initial = prompt(defaults, defaults.defaultAction, "Le texte initial");
  assert.equal(
    validate({ ...defaults, resultMode: undefined as never }).resultMode,
    defaults.resultMode,
  );
  assert.equal(
    validate({ ...defaults, resultMode: "review" }).resultMode,
    "review",
  );
  assert.throws(() => validate({ ...defaults, resultMode: "autre" as never }));
  assert.equal(
    revisionPrompt(initial, { previous: "Version 1", instruction: " " }),
    initial,
  );
  const next = revisionPrompt(initial, {
    previous: "Version 1",
    instruction: "Plus court",
  });
  assert.ok(
    next.startsWith(initial) &&
      next.includes("Version 1") &&
      next.endsWith("Plus court"),
  );
});
