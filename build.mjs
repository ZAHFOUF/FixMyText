import { build } from "esbuild";
import { copyFile } from "node:fs/promises";
await build({
  entryPoints: ["src/main.ts", "src/preload.ts", "src/menu-preload.ts"],
  outdir: "dist",
  bundle: true,
  platform: "node",
  external: ["electron", "koffi"],
});
await build({
  entryPoints: ["src/ui.tsx", "src/menu.tsx"],
  outdir: "dist",
  bundle: true,
  minify: true,
});
await copyFile("src/index.html", "dist/index.html");

await copyFile("src/menu.html", "dist/menu.html");
