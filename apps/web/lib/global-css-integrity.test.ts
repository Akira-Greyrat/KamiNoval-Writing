import { readFileSync } from "node:fs";

import postcss from "postcss";
import { describe, expect, it } from "vitest";

const css = readFileSync(
  new URL("../app/globals.css", import.meta.url),
  "utf8",
);

function normalize(value: string) {
  return value.replace(/\s+/gu, " ").trim();
}

function atRuleContext(rule: postcss.Rule) {
  const context: string[] = [];
  let parent = rule.parent;

  while (parent && parent.type !== "root") {
    if (parent.type === "atrule") {
      context.unshift(`@${parent.name} ${parent.params}`.trim());
    }
    parent = parent.parent;
  }

  return context.join(" | ");
}

describe("global CSS integrity", () => {
  it("parses successfully", () => {
    expect(() => postcss.parse(css)).not.toThrow();
  });

  it("does not retain exact duplicate rules in the same cascade context", () => {
    const rulesByFingerprint = new Map<string, number[]>();

    postcss.parse(css).walkRules((rule) => {
      const declarations = rule.nodes
        .filter((node): node is postcss.Declaration => node.type === "decl")
        .map(
          (declaration) =>
            `${declaration.prop}:${normalize(declaration.value)}${
              declaration.important ? " !important" : ""
            }`,
        )
        .join(";");
      const fingerprint = [
        atRuleContext(rule),
        normalize(rule.selector),
        declarations,
      ].join("\n");
      const line = rule.source?.start?.line ?? 0;

      rulesByFingerprint.set(fingerprint, [
        ...(rulesByFingerprint.get(fingerprint) ?? []),
        line,
      ]);
    });

    const duplicates = [...rulesByFingerprint.values()].filter(
      (lines) => lines.length > 1,
    );

    expect(duplicates).toEqual([]);
  });

  it("does not repeat an identical declaration inside one rule", () => {
    const duplicates: Array<{ line: number; selector: string }> = [];

    postcss.parse(css).walkRules((rule) => {
      const declarations = new Set<string>();

      for (const node of rule.nodes) {
        if (node.type !== "decl") {
          continue;
        }

        const fingerprint = `${node.prop}:${normalize(node.value)}:${node.important}`;
        if (declarations.has(fingerprint)) {
          duplicates.push({
            line: node.source?.start?.line ?? 0,
            selector: rule.selector,
          });
        }
        declarations.add(fingerprint);
      }
    });

    expect(duplicates).toEqual([]);
  });
});
