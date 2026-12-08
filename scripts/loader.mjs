import fs from "fs";
import path from "path";
import { fileURLToPath, pathToFileURL } from "url";

const rootDir = process.cwd();

export async function resolve(specifier, context, nextResolve) {
  let target = specifier;

  // Resolve @/ alias to ./src/
  if (target.startsWith("@/")) {
    target = path.resolve(rootDir, "src", target.slice(2));
  } else if (target.startsWith(".") || target.startsWith("/")) {
    const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : rootDir;
    target = path.resolve(parentDir, target);
  }

  if (path.isAbsolute(target)) {
    if (!fs.existsSync(target)) {
      if (fs.existsSync(target + ".ts")) {
        return { shortCircuit: true, url: pathToFileURL(target + ".ts").href };
      }
      if (fs.existsSync(target + ".tsx")) {
        return { shortCircuit: true, url: pathToFileURL(target + ".tsx").href };
      }
      if (fs.existsSync(path.join(target, "index.ts"))) {
        return { shortCircuit: true, url: pathToFileURL(path.join(target, "index.ts")).href };
      }
    } else if (fs.statSync(target).isDirectory() && fs.existsSync(path.join(target, "index.ts"))) {
      return { shortCircuit: true, url: pathToFileURL(path.join(target, "index.ts")).href };
    } else {
      return { shortCircuit: true, url: pathToFileURL(target).href };
    }
  }

  return nextResolve(specifier, context);
}
