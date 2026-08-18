import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// The SPA is the default site, served at "/" (by Express on a long-running
// host, or as Vercel's static output). Assets use an absolute "/" base so they
// resolve at the root. In dev, the API and uploads are proxied to Express.
export default defineConfig({
  base: "/",
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://localhost:4000",
      "/uploads": "http://localhost:4000",
      "/ws": { target: "ws://localhost:4000", ws: true },
    },
    fs: { allow: [".."] }, // allow importing the shared ../css/styles.css
  },
  build: { outDir: "dist", emptyOutDir: true },
});
