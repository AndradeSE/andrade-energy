const { execFileSync } = require("node:child_process");
const { writeFileSync } = require("node:fs");
const path = require("node:path");
let commit = process.env.RENDER_GIT_COMMIT || process.env.COMMIT_REF;
if (!commit) {
  try { commit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(); }
  catch { commit = "local"; }
}
writeFileSync(path.join(__dirname, "../dist/release.json"), JSON.stringify({ commit }));

// Levar a arte oficial junto ao módulo de faturas também em instalações somente dist.
require("node:fs").copyFileSync(
  path.join(__dirname, "../assets/andrade-portal-logo-final.png"),
  path.join(__dirname, "../dist/modules/faturas/andrade-portal-logo-final.png")
);
