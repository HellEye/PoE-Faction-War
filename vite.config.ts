import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
export default defineConfig({
  server: {
    port: 5173,
  },
  resolve: {
    dedupe: ["react", "react-dom", "@tanstack/react-query"],
    tsconfigPaths: true,
  },
  plugins: [tanstackStart(), react(), tailwindcss()],
});
