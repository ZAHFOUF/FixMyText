import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
await build({
  entryPoints: ["src/main.ts", "src/preload.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  external: ["electron"],
});
await build({
  entryPoints: ["src/ui.tsx"],
  outdir: "dist",
  bundle: true,
  minify: true,
});
await copyFile("src/index.html", "dist/index.html");
