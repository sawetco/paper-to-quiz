"use strict";
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { nextReleaseVersion, updatePluginHeader, preparePaperRelease } = require("./release-plan.cjs");
test("only a conventional feature subject selects a minor release", () => {
  const dependencyBump = "chore(deps): refresh tooling\n\nUpstream changelog\nfeat: add upstream support";
  assert.equal(nextReleaseVersion("1.5.1", [dependencyBump, "fix: recover an interrupted save"]), "1.5.2");
  assert.equal(nextReleaseVersion("1.5.1", [dependencyBump, "feat(student): show a new result view\n\nDetails"]), "1.6.0");
});
test("a breaking subject or body still requires a reviewed major version", () => {
  for (const message of ["feat(student)!: change the result API", "fix: replace the endpoint\n\nBREAKING CHANGE: revise integrations"]) {
    assert.throws(() => nextReleaseVersion("1.5.1", [message]), /owner to choose and review a major version/);
  }
});
test("WordPress release headers preserve aligned whitespace and reject baseline drift", () => {
  for (const gap of [" ", "     ", "\t"]) {
    const source = `/**\n * Version:${gap}1.2.0\n */\n`;
    assert.equal(updatePluginHeader(source, "1.2.0", "1.2.1"), source.replace("1.2.0", "1.2.1"));
  }
  assert.throws(() => updatePluginHeader("no header", "1.2.0", "1.2.1"), /baseline/);
  assert.throws(() => updatePluginHeader(" * Version: 1.1.0", "1.2.0", "1.2.1"), /baseline/);
});
test("the real next-version snapshot passes the existing full metadata validator without changing source", () => {
  const root = path.resolve(__dirname, "../..");
  const source = fs.readFileSync(path.join(root, "paper-to-quiz.php"), "utf8");
  const current = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
  const parts = current.split(".").map(Number); parts[2]++;
  const next = parts.join(".");
  const files = preparePaperRelease(current, next, root);
  assert.match(files["paper-to-quiz.php"], new RegExp(`Version:[ \\t]+${next.replaceAll(".", "\\.")}`));
  assert(files["paper-to-quiz.php"].includes(`PAPER_TO_QUIZ_VERSION', '${next}'`));
  assert(files["readme.txt"].includes(`Stable tag: ${next}`));
  assert.equal(fs.readFileSync(path.join(root, "paper-to-quiz.php"), "utf8"), source);
});

test("a reviewed major version retains pending notes without a second release entry", () => {
  const root = path.resolve(__dirname, "../..");
  const stage = fs.mkdtempSync(path.join(require("node:os").tmpdir(), "ptq-reviewed-notes-"));
  try {
    const current = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
    const major = Number(current.split(".")[0]) + 1;
    const next = major + ".0.0";
    for (const name of ["package.json", "package-lock.json", "paper-to-quiz.php", "languages/paper-to-quiz.pot", "third-party-licenses.txt"]) {
      fs.mkdirSync(path.dirname(path.join(stage, name)), { recursive: true });
      fs.copyFileSync(path.join(root, name), path.join(stage, name));
    }
    const original = fs.readFileSync(path.join(root, "readme.txt"), "utf8");
    const notes = "* Review scores by subject.\n* Keep existing rankings.";
    const pending = original.replace(/== Changelog ==\s*(?:= Unreleased =[\s\S]*?(?=\n= \d))?/, "== Changelog ==\n\n= Unreleased =\n" + notes + "\n\n");
    fs.writeFileSync(path.join(stage, "readme.txt"), pending);
    const readme = preparePaperRelease(current, next, stage)["readme.txt"];
    assert(!readme.includes("= Unreleased ="));
    assert(readme.includes("= " + next + " =\n" + notes));
    assert.equal(readme.split("= " + next + " =").length, 2);
  } finally {
    fs.rmSync(stage, { recursive: true, force: true });
  }
});
