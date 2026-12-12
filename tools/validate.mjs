/* CLI: проверка data/hsk1.json. Код выхода 1, если есть ошибки. */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { validateData } from "./lib/validate-data.mjs";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data/hsk1.json"), "utf8"));
const { errors, warnings, stats } = validateData(data);

console.log("статистика:", JSON.stringify(stats, null, 2));
if (warnings.length) {
  console.log(`\nпредупреждения (${warnings.length}):`);
  warnings.forEach((w) => console.log("  · " + w));
}
if (errors.length) {
  console.error(`\nошибки (${errors.length}):`);
  errors.forEach((e) => console.error("  · " + e));
  process.exit(1);
}
console.log("\nданные в порядке");
