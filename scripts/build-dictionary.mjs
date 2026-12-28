// Build first-letter bundles so a lookup never needs to send the selected word.
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { gzipSync } from "node:zlib";

const output = "public/dictionary/v1";
await mkdir(output, { recursive: true });
const files = new Map();
const read = async (name) => readFile("node_modules/wordnet-db/dict/" + name, "utf8");
let license;
for (const [ext, part] of Object.entries({
  noun: "noun",
  verb: "verb",
  adj: "adjective",
  adv: "adverb",
})) {
  const data = (await read("data." + ext)).split("\n");
  license ??= data
    .filter((line) => line.startsWith(" "))
    .map((line) => line.replace(/^\s*\d+ /, "").trimEnd())
    .join("\n");
  const byId = new Map();
  for (const line of data) {
    if (!/^\d{8} /.test(line)) continue;
    const gloss = line.split(" | ")[1]?.trim().split(/;\s*"/)[0];
    if (gloss) byId.set(line.slice(0, 8), gloss);
  }
  for (const line of (await read("index." + ext)).split("\n")) {
    if (!/^[a-z]+(?:['-][a-z]+)* /.test(line)) continue;
    const fields = line.trim().split(/\s+/);
    const word = fields[0],
      count = Number(fields[2]);
    const definitions = fields
      .slice(-count)
      .slice(0, 2)
      .map((id) => byId.get(id))
      .filter(Boolean);
    if (!definitions.length) continue;
    if (!files.has(word[0])) files.set(word[0], Object.create(null));
    const entries = files.get(word[0]);
    (entries[word] ??= []).push([part, ...definitions]);
  }
}
await writeFile(output + "/LICENSE.txt", license);
for (const [letter, entries] of files) {
  await writeFile(output + "/" + letter + ".bin", gzipSync(JSON.stringify({ license, entries })));
}
