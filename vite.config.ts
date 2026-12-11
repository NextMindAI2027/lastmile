import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

// Certificado autofirmado de desarrollo (certs/). La cámara del móvil
// (getUserMedia) exige contexto seguro: HTTPS o localhost.
const projectDir = path.dirname(fileURLToPath(import.meta.url));
const keyFile = path.join(projectDir, 'certs', 'dev-key.pem');
const certFile = path.join(projectDir, 'certs', 'dev-cert.pem');
const httpsConfig = fs.existsSync(keyFile) && fs.existsSync(certFile)
  ? { key: fs.readFileSync(keyFile), cert: fs.readFileSync(certFile) }
  : undefined;

// La raíz conserva los prototipos HTML originales (login.html, DashBoardReceptor.html…).
// Vite, por defecto, resuelve /login o /dashboardreceptor hacia esos .html y nunca
// llega a la SPA. Este middleware fuerza index.html para las rutas de la app,
// manteniendo intactos los prototipos (se abren con su .html explícito).
function spaRoutesBeforeHtmlPrototypes(): Plugin {
  return {
    name: 'spa-routes-before-html-prototypes',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const raw = req.url || '/';
        const pathname = raw.split('?')[0];
        if (!pathname || pathname === '/' || pathname.includes('.')) return next();
        if (pathname.startsWith('/api') || pathname.startsWith('/@') || pathname.startsWith('/src') || pathname.startsWith('/node_modules')) {
          return next();
        }
        req.url = '/index.html';
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), spaRoutesBeforeHtmlPrototypes()],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
    https: httpsConfig,
    // Permite el dominio efímero del túnel HTTPS (cloudflared quick tunnel).
    allowedHosts: ['.trycloudflare.com'],
    // El frontend llama a /api/v1 (mismo origen, http o https) y Vite lo
    // reenvía al backend en 127.0.0.1:8000: sin CORS ni contenido mixto.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
      },
    },
  },
});
