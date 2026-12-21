// Node strip-types resolver hook: lets .mjs tests import project .ts modules
// whose internal imports use bundler-style extensionless specifiers
// ("./pricing" -> "./pricing.ts", "./catalog" -> "./catalog/index.ts").

export async function resolve(specifier, context, next) {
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
