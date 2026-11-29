import { beforeAll, describe, expect, test } from "bun:test"
import { readdirSync, readFileSync } from "node:fs"
import { dirname, join, relative, resolve } from "node:path"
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

describe("shared package architecture rules", () => {
  // Archunit parses the project once and caches the graph for every later rule. Pay for
  // that parse here, under a timeout sized for it, rather than in whichever rule runs first.
  beforeAll(async () => {
    await projectFiles().inPath("src/**").shouldNot().dependOnFiles().inPath("node_modules/**").check()
  }, 30_000)

  test("should not have circular dependencies", async () => {
    expect(await projectFiles().inFolder("src/**").should().haveNoCycles().check()).toEqual([])
  })

  test("imports no app code", () => {
    const violations = sourceFiles("src").flatMap((file) =>
      specifiers(file)
        .filter((specifier) => {
          if (/^(@\/|@test\/|@messages\/|@csk-hub\/(api|web)(\/|$))/.test(specifier)) return true
          if (!specifier.startsWith(".")) return false
          return relative(root, resolve(root, dirname(file), specifier)).startsWith("..")
        })
        .map((specifier) => `${file} -> ${specifier}`)
    )

    expect(violations).toEqual([])
  })

  test("core does not depend on features", async () => {
    expect(
      await projectFiles().inPath("src/core/**").shouldNot().dependOnFiles().inPath("src/features/**").check()
    ).toEqual([])
  })

  test("shared does not depend on core", async () => {
    expect(
      await projectFiles().inPath("src/shared/**").shouldNot().dependOnFiles().inPath("src/core/**").check()
    ).toEqual([])
  })

  test("shared does not depend on features", async () => {
    expect(
      await projectFiles().inPath("src/shared/**").shouldNot().dependOnFiles().inPath("src/features/**").check()
    ).toEqual([])
  })

  test("never imports the i18n library", () => {
    const violations = sourceFiles("src").filter((file) =>
      specifiers(file).some((specifier) => /^(next-intl|use-intl)(\/|$)/.test(specifier))
    )

    expect(violations).toEqual([])
  })
})

// A clean install links only a project's direct dependencies where TypeScript looks, so a type
// library reached through another package (bun-types through @types/bun) is missing there.
test("every type library the shared TypeScript config names is a direct dependency of each project", () => {
  const workspace = resolve(root, "../..")
  const { compilerOptions } = JSON.parse(readFileSync(join(workspace, "tsconfig.base.json"), "utf8"))
  const missing = [".", "apps/api", "apps/web", "packages/shared"].flatMap((project) => {
    const manifest = JSON.parse(readFileSync(join(workspace, project, "package.json"), "utf8"))
    const dependencies = { ...manifest.dependencies, ...manifest.devDependencies }
    return (compilerOptions.types as string[])
      .filter((library) => !(library in dependencies) && !(`@types/${library}` in dependencies))
      .map((library) => `${project}: ${library}`)
  })

  expect(missing).toEqual([])
})
