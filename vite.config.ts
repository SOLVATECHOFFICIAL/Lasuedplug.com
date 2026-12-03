import fs from 'node:fs';
import path from 'node:path';
import { defineConfig, loadEnv, Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const DEFAULT_SITE_URL = 'https://epemarketplug.vercel.app';

function normalizeSiteUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return DEFAULT_SITE_URL;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return withProto.replace(/\/+$/, '');
}

function siteUrlRewritePlugin(siteUrl: string): Plugin {
  const normalized = normalizeSiteUrl(siteUrl);
  let outDir = 'dist';

  return {
    name: 'site-url-rewrite',
    configResolved(config) {
      outDir = config.build.outDir || 'dist';
    },
    transformIndexHtml(html) {
      if (normalized === DEFAULT_SITE_URL) return html;
      return html.split(DEFAULT_SITE_URL).join(normalized);
    },
    closeBundle() {
      if (normalized === DEFAULT_SITE_URL) return;
      for (const fileName of ['robots.txt', 'sitemap.xml']) {
        const filePath = path.resolve(outDir, fileName);
        if (fs.existsSync(filePath)) {
          const content = fs.readFileSync(filePath, 'utf-8');
          if (content.includes(DEFAULT_SITE_URL)) {
            fs.writeFileSync(
              filePath,
              content.split(DEFAULT_SITE_URL).join(normalized),
              'utf-8'
            );
          }
        }
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const siteUrl = env.VITE_SITE_URL || process.env.VITE_SITE_URL || DEFAULT_SITE_URL;

  return {
    plugins: [react(), siteUrlRewritePlugin(siteUrl)],
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true,
    },
    preview: {
      host: '0.0.0.0',
      port: 3000,
    },
  };
});
