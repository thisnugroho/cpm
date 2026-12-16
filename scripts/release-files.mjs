// Writes the two files a release needs from CHANGELOG.md and the signed updater archive:
//   notes.md     text of the GitHub Release
//   latest.json  what installed copies of CPM read when the user checks for updates
// Usage: node scripts/release-files.mjs <archive.app.tar.gz> <download-url> <out-dir>
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";

const [archive, url, outDir] = process.argv.slice(2);
if (!archive || !url || !outDir) throw new Error("usage: release-files.mjs <archive> <download-url> <out-dir>");

const { version } = JSON.parse(readFileSync("src-tauri/tauri.conf.json", "utf8"));
const section = readFileSync("CHANGELOG.md", "utf8")
  .split("\n## ")
  .slice(1)
  .find((s) => s.startsWith(`${version} - `));
if (!section) throw new Error(`CHANGELOG.md has no section for ${version}`);
const notes = section.slice(section.indexOf("\n")).trim();

// One universal archive serves both architectures.
const platform = { url, signature: readFileSync(`${archive}.sig`, "utf8").trim() };
const latest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: { "darwin-aarch64": platform, "darwin-x86_64": platform },
};
writeFileSync(join(outDir, "latest.json"), JSON.stringify(latest, null, 2));
writeFileSync(join(outDir, "notes.md"), `${notes}\n`);
