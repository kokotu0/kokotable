import { pathToFileURL } from "node:url";
import { main } from "./demo_shop/app.js";

export { openDemoShop } from "./demo_shop/app.js";

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
