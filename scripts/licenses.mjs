// Collects the licences of everything that ends up in the app into one file, which the app serves at
// /third-party-licenses.txt. The release workflow runs it; there is no need to while developing.
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

const run = (command, args) => JSON.parse(execFileSync(command, args, { encoding: "utf8", maxBuffer: 1 << 28 }));

function licenceText(folder) {
  const names = readdirSync(folder).filter((name) => /^(licen[cs]e|copying|notice|unlicense)/i.test(name) && !/\.(js|ts|rs|html)$/.test(name));
  return names
    .map((name) => {
      try {
        return readFileSync(`${folder}/${name}`, "utf8").trim();
      } catch {
        return ""; // A folder of licences.
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

const npm = Object.values(run("pnpm", ["--filter", "ui", "licenses", "list", "--prod", "--json"]))
  .flat()
  .map(({ name, versions, license, homepage, paths }) => ({ name, version: versions.join(", "), license, url: homepage, folder: paths[0] }));
const rust = run("cargo", ["metadata", "--format-version", "1", "--locked"])
  .packages.filter((item) => item.source)
  .map(({ name, version, license, repository, manifest_path }) => ({ name, version, license, url: repository, folder: dirname(manifest_path) }));

// Many packages share the same text, so each text appears once.
const byText = new Map();
for (const { folder, ...item } of [...npm, ...rust]) {
  const text = licenceText(folder);
  byText.set(text, [...(byText.get(text) ?? []), item]);
}
const parts = [...byText].map(([text, items]) => {
  const list = items.map(({ name, version, license, url }) => `${name} ${version} (${license ?? "see below"})${url ? ` ${url}` : ""}`);
  return `${list.join("\n")}\n\n${text || "No licence file in the package. The licence is named above."}`;
});
const intro = "Screen Mapper is built with the software below. Its source is at the address beside each name.";
writeFileSync(new URL("../ui/public/third-party-licenses.txt", import.meta.url), [intro, ...parts].join(`\n\n${"-".repeat(80)}\n\n`) + "\n");
console.log(`Listed ${npm.length + rust.length} packages`);
