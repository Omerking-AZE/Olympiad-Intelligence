import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
const input = "public/favicon.svg";
const output = "public/favicon-512.png";
if (!existsSync(input)) throw new Error("Canonical logo SVG is missing: " + input);
execFileSync("npm", ["exec", "--yes", "--package=sharp-cli@6.1.0", "--",
  "sharp", "-i", input, "-o", output, "-f", "png", "resize", "512", "512"
], { stdio: "inherit" });
if (!existsSync(output) || statSync(output).size < 1024) throw new Error("512px PNG brand icon generation failed.");
