import { defineConfig } from "vite";
import { copyFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

// https://vitejs.dev/config/
export default defineConfig({
  // Verse8 serves the build from a sub-path: keep relative asset URLs.
  base: "./",
  build: {
    outDir: "dist",
    // Skip gzip-size reporting: our users don't optimize by bundle size,
    // and it only slows the build. Output is byte-identical.
    reportCompressedSize: false,
    // Game bundles (three/phaser) legitimately ship 1-3MB single chunks, so
    // the default 500 kB advisory fires on every build as noise. Keep the
    // warning only for genuinely pathological (5MB+) chunks.
    chunkSizeWarningLimit: 5000,
  },
  plugins: [
    {
      // The game server (server/src/server.ts, the account save) ships as dist/server.js next to the game.
      // `npm run build` compiles it first (gameserver-node build); do not remove this plugin.
      name: "copy-server-dist",
      writeBundle() {
        const from = resolve(__dirname, "server/dist/server.js"), to = resolve(__dirname, "dist/server.js");
        if (existsSync(from)) copyFileSync(from, to);
        else console.warn("server/dist/server.js not found: run `npm run build:server` first");
      },
    },
  ],
});
