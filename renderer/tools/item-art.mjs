// Finds pictures for the items that public/data/en/items.ndjson has none for.
// Run it after taking in new Exiled Exchange 2 data: node tools/item-art.mjs
import fs from "node:fs";

const HOST = "https://repoe-fork.github.io/poe2/";
const DIR = "Art/2DItems/";
const data = new URL("../public/data/", import.meta.url);

async function artByName(file) {
  const entries = Object.values(await (await fetch(HOST + file)).json());
  const out = new Map();
  for (const { name, visual_identity: look } of entries) {
    if (look?.dds_file?.startsWith(DIR) && !out.has(name)) {
      out.set(name, look.dds_file.slice(DIR.length).replace(/\.dds$/, ""));
    }
  }
  return out;
}

const [bases, uniques] = await Promise.all(
  ["base_items.min.json", "uniques.min.json"].map(artByName),
);
const lines = fs
  .readFileSync(new URL("en/items.ndjson", data), "utf8")
  .trim()
  .split("\n");
const found = {};
for (const { icon, namespace, refName } of lines.map((l) => JSON.parse(l))) {
  if (icon && icon !== "%NOT_FOUND%") continue;
  const path = (namespace === "UNIQUE" ? uniques : bases).get(refName);
  if (path) found[`${namespace}/${refName}`] = path;
}
const sorted = Object.fromEntries(
  Object.entries(found).sort(([a], [b]) => (a < b ? -1 : 1)),
);
fs.writeFileSync(
  new URL("item-art.json", data),
  JSON.stringify(sorted, null, 0).replaceAll('","', '",\n"') + "\n",
);
console.log(`${Object.keys(sorted).length} pictures`);
