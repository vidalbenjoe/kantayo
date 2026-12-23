// Fails the build if the TV page contains syntax that Chromium 63 cannot read.
import { globSync, readFileSync, statSync } from "node:fs";
import { parse } from "acorn";

const files = globSync("public/tv/assets/*.js");
if (files.length === 0) throw new Error("The TV page has not been built.");
for (const file of files) {
  // Chromium 63 supports ES2018 syntax, apart from some regular expressions.
  parse(readFileSync(file, "utf8"), {
    ecmaVersion: 2018,
    sourceType: "module",
  });
  console.log(
    `${file}: ${Math.round(statSync(file).size / 1024)} KB, readable`,
  );
}

// Old engines skip a whole font when they do not know its format.
for (const file of globSync("public/tv/assets/*.css")) {
  const css = readFileSync(file, "utf8");
  if (/tech\(|-variations/.test(css) || !css.includes("woff2")) {
    throw new Error(`${file} declares fonts that Chromium 63 cannot load.`);
  }
}
