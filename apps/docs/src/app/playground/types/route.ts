import { readFile, readdir } from "node:fs/promises";
import path from "node:path";

// The type declarations the playground's code editor checks the code against, as one JSON file
// made at build time: `{ "node_modules/<package>/<file>": "<text>" }`.
export const dynamic = "force-static";

// The packages as this app installs them (the bundler would rewrite `require.resolve`).
const modules = path.join(process.cwd(), "node_modules");

async function declarations(dir: string, prefix: string, out: Record<string, string>) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) await declarations(full, `${prefix}${entry.name}/`, out);
    else if (entry.name.endsWith(".d.ts")) out[`${prefix}${entry.name}`] = await readFile(full, "utf8");
  }
}

/** A package whose built declarations sit next to its entry file. */
async function built(name: string, out: Record<string, string>) {
  const dist = path.join(modules, name, "dist");
  const prefix = `node_modules/${name}/`;
  await declarations(dist, prefix, out);
  out[`${prefix}package.json`] = JSON.stringify({ name, types: "index.d.ts" });
}

export async function GET() {
  const files: Record<string, string> = {};
  await built("@nmmty/lazycanvas", files);
  await built("@nmmty/adapter-react", files);
  const react = path.join(modules, "@types/react");
  for (const file of ["index.d.ts", "global.d.ts", "jsx-runtime.d.ts"]) {
    files[`node_modules/@types/react/${file}`] = await readFile(path.join(react, file), "utf8");
  }
  files["node_modules/@types/react/package.json"] = JSON.stringify({ name: "@types/react", types: "index.d.ts" });
  // React's types only need the name of csstype's style object: its 900 kB of CSS properties stay out.
  files["node_modules/csstype/index.d.ts"] =
    "export interface Properties<TLength = (string & {}) | 0, TTime = string & {}> { [property: string]: any }\n";
  files["node_modules/csstype/package.json"] = JSON.stringify({ name: "csstype", types: "index.d.ts" });
  return Response.json(files);
}
