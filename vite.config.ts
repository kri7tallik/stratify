import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

/**
 * Content-Security-Policy for production builds (GitHub Pages can't send headers, so it's a <meta> tag).
 * Only our own scripts run; network calls go only to our Supabase project; images may come from any
 * https source (lineup screenshots are hot-linked from the articles they're credited to).
 * Not applied in dev — Vite's HMR needs inline scripts and websockets.
 */
function csp(supabaseUrl: string | undefined): Plugin {
  const sb = supabaseUrl ? new URL(supabaseUrl).origin : "";
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' https: data: blob:",
    "font-src 'self' data:",
    `connect-src 'self' ${sb} ${sb.replace("https://", "wss://")} ipc: http://ipc.localhost`.trim(),
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
    "media-src 'self' https:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ].join("; ");
  return {
    name: "stratify-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace("<head>", `<head>\n    <meta http-equiv="Content-Security-Policy" content="${policy}" />\n    <meta name="referrer" content="strict-origin-when-cross-origin" />`);
    },
  };
}

// Tauri expects a fixed port and no screen clearing.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  return {
    // GitHub Pages serves the site from /stratify/; Tauri and local dev use /
    base: process.env.GITHUB_PAGES ? "/stratify/" : "/",
    plugins: [react(), csp(env.VITE_SUPABASE_URL)],
    clearScreen: false,
    resolve: { alias: { "@": path.resolve(__dirname, "src") } },
    server: { port: 1420, strictPort: true },
    envPrefix: ["VITE_", "TAURI_"],
    build: { target: "es2021", sourcemap: false, chunkSizeWarningLimit: 1200 },
  };
});
