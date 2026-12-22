import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./demo_db.py", import.meta.url));
execFileSync("python3", [script, ...process.argv.slice(2)], { stdio: "inherit" });
