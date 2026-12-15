import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Cross-platform static export: works in Windows PowerShell too, where
// `NEXT_STATIC_EXPORT=1 next build` shell syntax does not.
const frontendDir = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const require = createRequire(import.meta.url);
const nextBin = require.resolve("next/dist/bin/next");

const result = spawnSync(process.execPath, [nextBin, "build"], {
  cwd: frontendDir,
  stdio: "inherit",
  env: { ...process.env, NEXT_STATIC_EXPORT: "1" },
});

process.exit(result.status ?? 1);
