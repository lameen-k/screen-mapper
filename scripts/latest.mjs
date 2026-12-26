// Writes latest.json, which tells every Screen Mapper about the newest version. The desktop app also finds
// its update in it. Usage: node scripts/latest.mjs <version> <address of the release's files> [app.tar.gz.sig]
import { existsSync, readFileSync, writeFileSync } from "node:fs";

const [version, address, signatureFile] = process.argv.slice(2);
if (!/^\d+\.\d+\.\d+/.test(version ?? "") || !address) throw new Error("Give a version and an address");

const platforms = {};
if (signatureFile && existsSync(signatureFile)) {
  const update = { url: `${address}/Screen-Mapper-mac.app.tar.gz`, signature: readFileSync(signatureFile, "utf8").trim() };
  // One app for both kinds of Mac.
  platforms["darwin-aarch64"] = update;
  platforms["darwin-x86_64"] = update;
}
writeFileSync("latest.json", `${JSON.stringify({ version, pub_date: new Date().toISOString(), platforms }, null, 2)}\n`);
