import { cloudflare } from "@cloudflare/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    // The API doesn't use Cloudflare's types (see worker.ts), so none are generated.
    cloudflare({ viteEnvironment: { name: "worker" }, types: { generate: false } }),
  ],
});
