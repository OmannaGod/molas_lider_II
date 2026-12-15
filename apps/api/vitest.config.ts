import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["./test/setup/global-setup.ts"],
    setupFiles: ["./test/setup/env.ts"],
    // banco de teste compartilhado: arquivos em série
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 60000,
  },
});
