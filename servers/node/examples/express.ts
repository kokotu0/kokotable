import { pathToFileURL } from "node:url";
import { main } from "./conformance/app.js";

export { createApp, listen } from "./conformance/app.js";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
