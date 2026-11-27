import { beforeAll, describe, expect, test } from "bun:test"
import { existsSync, readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { projectFiles } from "archunit"

// Paths are relative to this package, wherever the test runner started.
const root = import.meta.dir

function sourceFiles(dir: string): string[] {
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return sourceFiles(path)
    return /\.tsx?$/.test(entry.name) ? [path] : []
  })
}

/** Every module specifier a file names, including type-only and dynamic imports and module mocks. */
function specifiers(file: string): string[] {
  const source = readFileSync(join(root, file), "utf8")
  return [
    ...source.matchAll(/(?:\bfrom|\bimport|\bimport\(|\brequire\(|mock\.module\()\s*\(?\s*["']([^"'\n]+)["']/g)
  ].map(([, specifier]) => specifier as string)
}

/** The feature a file belongs to, or null when it sits outside `src/features`. */
function featureOwning(file: string): string | null {
  return file.match(/^src\/features\/([\w.-]+)\//)?.[1] ?? null
}

/**
 * Subfeature entrypoints are legitimate targets, so a path counts as public when the
 * directory it names has an `index.ts`. Anything else is a deep implementation import.
 */
function isEntrypoint(sourceRoot: string, feature: string, subpath: string): boolean {
  return existsSync(join(root, sourceRoot, "features", feature, subpath, "index.ts"))
}

describe("API architecture rules", () => {
  // Archunit parses the project once and caches the graph for every later rule. Pay for
  // that parse here, under a timeout sized for it, rather than in whichever rule runs first.
  beforeAll(async () => {
    await projectFiles().inPath("src/**").shouldNot().dependOnFiles().inPath("node_modules/**").check()
  }, 30_000)

  test("should not have circular dependencies", async () => {
    expect(await projectFiles().inFolder("src/**").should().haveNoCycles().check()).toEqual([])
  })

  test("core does not depend on features", async () => {
    expect(
      await projectFiles().inPath("src/core/**").shouldNot().dependOnFiles().inPath("src/features/**").check()
    ).toEqual([])
  })

  test("only core i18n imports the i18n library", () => {
    const violations = sourceFiles("src")
      .filter((file) => !file.startsWith("src/core/i18n/"))
      .filter((file) => specifiers(file).some((specifier) => /^(next-intl|use-intl)(\/|$)/.test(specifier)))

    expect(violations).toEqual([])
  })

  test("features are reached only through a public entrypoint", () => {
    const violations = sourceFiles("src").flatMap((file) => {
      const owner = featureOwning(file)
      const source = readFileSync(join(root, file), "utf8")
      return [...source.matchAll(/from\s+"(@|@csk-hub\/shared)\/features\/([\w.-]+)\/([^"]+)"/g)]
        .filter(([, alias, feature, subpath]) => {
          const sourceRoot = alias === "@" ? "src" : "../../packages/shared/src"
          return feature !== owner && !isEntrypoint(sourceRoot, feature as string, subpath as string)
        })
        .map(([, alias, feature, subpath]) => `${file} -> ${alias}/features/${feature}/${subpath}`)
    })

    expect(violations).toEqual([])
  })

  test("only the request session helper calls auth.api.getSession", () => {
    const violations = sourceFiles("src")
      .filter((file) => file !== "src/core/auth/request-session.ts")
      .filter((file) => /\bauth\s*\.\s*api\s*\.\s*getSession\s*\(/.test(readFileSync(join(root, file), "utf8")))

    expect(violations).toEqual([])
  })
})
