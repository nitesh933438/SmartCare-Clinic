import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
const root = process.cwd();
const workboxFile = path.join(
  root,
  "node_modules",
  "workbox-build",
  "build",
  "lib",
  "bundle.js"
);
const viteFile = path.join(root, "node_modules", "vite", "bin", "vite.js");
const nativeImport = 'const rollup_1 = require("rollup");';
const wasmImport = 'const rollup_1 = require("@rollup/wasm-node");';
if (!fs.existsSync(workboxFile) || !fs.existsSync(viteFile)) {
  console.error("Required Workbox or Vite file not found. No files changed.");
  process.exit(1);
}
const original = fs.readFileSync(workboxFile, "utf8");
const occurrences = original.split(nativeImport).length - 1;
let patched = false;
try {
  if (occurrences === 1) {
    fs.writeFileSync(workboxFile, original.replace(nativeImport, wasmImport));
    patched = true;
  } else if (!original.includes(wasmImport)) {
    throw new Error("Unexpected Workbox version/content. No patch applied.");
  }
  console.log("Building with Rollup WASM...");
  const result = spawnSync(process.execPath, [viteFile, "build"], {
    cwd: root,
    stdio: "inherit"
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
} finally {
  if (patched) {
    fs.writeFileSync(workboxFile, original);
    console.log("Original Workbox file restored.");
  }
}
