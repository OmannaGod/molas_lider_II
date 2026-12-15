import { defineConfig } from "tsup";

export default defineConfig({
  // server = API; bootstrap = seed de produção (roda no entrypoint do container)
  entry: { server: "src/server.ts", bootstrap: "prisma/bootstrap.ts" },
  format: ["esm"],
  target: "node22",
  platform: "node",
  outDir: "dist",
  clean: true,
  sourcemap: true,
  // @molas/shared é TS puro (sem build): embute no bundle
  noExternal: ["@molas/shared"],
});
