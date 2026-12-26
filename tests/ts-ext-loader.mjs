// Node strip-types resolver hook: lets .mjs tests import project .ts modules
// whose internal imports use bundler-style extensionless specifiers
// ("./pricing" -> "./pricing.ts", "./catalog" -> "./catalog/index.ts")
// or tsconfig "@/*" path aliases ("@/urlaach/..." -> "<repo>/src/urlaach/...").

const SRC_ROOT = new URL("../src/", import.meta.url);

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    const rel = specifier.slice(2);
    const hasExt = /\.[a-zA-Z0-9]+$/.test(rel);
    const candidates = hasExt ? [rel] : [`${rel}.ts`, `${rel}.tsx`, `${rel}/index.ts`];
    for (const candidate of candidates) {
      try {
        return await next(new URL(candidate, SRC_ROOT).href, context);
      } catch {
        // try next candidate
      }
    }
  }
  try {
    return await next(specifier, context);
  } catch (err) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !/\.[a-zA-Z0-9]+$/.test(specifier)
    ) {
      for (const candidate of [`${specifier}.ts`, `${specifier}/index.ts`]) {
        try {
          return await next(candidate, context);
        } catch {
          // try next candidate
        }
      }
    }
    throw err;
  }
}
