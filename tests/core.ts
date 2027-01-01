import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { defaults, load, save, validate } from "../src/config";
import { locate, Codex } from "../src/codex";
import { prompt } from "../src/prompt";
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
