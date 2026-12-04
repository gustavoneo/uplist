import { describe, expect, it } from "vitest";
import ts from "typescript";
import path from "node:path";

const root = process.cwd();
const config = ts.readConfigFile(path.join(root, "tsconfig.json"), ts.sys.readFile);
const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);

describe("UpLIST schema type resolution", () => {
  it("keeps generated client and middleware type imports on the retained schema", () => {
    for (const name of ["client.ts", "client.server.ts", "auth-middleware.ts"]) {
      const file = path.join(root, "src/integrations/supabase", name);
      const resolved = ts.resolveModuleName("./types", file, parsed.options, ts.sys);
      expect(resolved.resolvedModule?.resolvedFileName).toBe(
        path.join(root, "src/integrations/supabase/types.uplist.ts"),
      );
    }
  });

  it("uses the same schema for application type aliases", () => {
    const resolved = ts.resolveModuleName("@/integrations/supabase/types",
      path.join(root, "src/hooks/use-cloud-store.ts"), parsed.options, ts.sys);
    expect(resolved.resolvedModule?.resolvedFileName).toBe(
      path.join(root, "src/integrations/supabase/types.uplist.ts"),
    );
  });

  it("preserves normal resolution for modules without an UpLIST override", () => {
    const resolved = ts.resolveModuleName("@/lib/utils",
      path.join(root, "src/hooks/use-cloud-store.ts"), parsed.options, ts.sys);
    expect(resolved.resolvedModule?.resolvedFileName).toBe(path.join(root, "src/lib/utils.ts"));
  });
});