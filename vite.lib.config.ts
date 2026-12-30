import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { scopeCss } from './build-tools/scopeCss';

const entry = path.resolve(__dirname, 'src/lib.ts');
const outDir = path.resolve(__dirname, process.env.BPMN_EDITOR_LIB_OUT ?? 'dist-lib');
const pkg = JSON.parse(fs.readFileSync(path.resolve(__dirname, 'package.json'), 'utf8'));

/** Emits type declarations with the `@/` alias rewritten to relative paths, and a package manifest. */
function libraryPackage(): Plugin {
  return {
    name: 'bpmn-editor-library-package',
    apply: 'build',
    closeBundle() {
      const typesDir = path.join(outDir, 'types');
      execFileSync(
        process.execPath,
        [path.resolve(__dirname, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.lib.json', '--outDir', typesDir],
        { cwd: __dirname, stdio: 'inherit' },
      );
      // Keep only the declarations reachable from the entry point.
      const kept = new Map<string, string>();
      const pending = [path.join(typesDir, 'lib.d.ts')];
      while (pending.length > 0) {
        const file = pending.pop()!;
        if (kept.has(file)) continue;
        const dir = path.dirname(file);
        let rel = path.relative(dir, typesDir).split(path.sep).join('/');
        if (!rel.startsWith('.')) rel = rel ? `./${rel}` : '.';
        const code = fs.readFileSync(file, 'utf8').replace(/(['"])@\//g, `$1${rel}/`);
        kept.set(file, code);
        for (const [, spec] of code.matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]*)['"]/g)) {
          const base = path.resolve(dir, spec);
          const found = [`${base}.d.ts`, path.join(base, 'index.d.ts')].find((f) => fs.existsSync(f));
          if (!found) throw new Error(`Cannot resolve "${spec}" from ${file}`);
          pending.push(found);
        }
      }
      fs.rmSync(typesDir, { recursive: true });
      for (const [file, code] of kept) {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, code);
      }
      const manifest = {
        name: pkg.name,
        version: pkg.version,
        type: 'module',
        main: './bpmn-editor.js',
        module: './bpmn-editor.js',
        types: './types/lib.d.ts',
        exports: {
          '.': { types: './types/lib.d.ts', import: './bpmn-editor.js' },
          './style.css': './style.css',
        },
        sideEffects: ['**/*.css'],
        peerDependencies: { react: '^19.0.0', 'react-dom': '^19.0.0' },
      };
      fs.writeFileSync(path.join(outDir, 'package.json'), JSON.stringify(manifest, null, 2) + '\n');
    },
  };
}

function scopedStyles(): Plugin {
  return {
    name: 'bpmn-editor-scoped-styles',
    apply: 'build',
    enforce: 'post',
    // Added here so the generated declarations carry no CSS import.
    transform(code, id) {
      if (id === entry) return `${code}\nimport './editor/styles.css';\n`;
    },
    generateBundle(_options, bundle) {
      for (const file of Object.values(bundle)) {
        if (file.type === 'asset' && file.fileName.endsWith('.css')) {
          file.source = scopeCss(String(file.source));
        }
      }
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), scopedStyles(), libraryPackage()],
  resolve: { alias: { '@': path.resolve(__dirname, './src') } },
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    outDir,
    emptyOutDir: true,
    copyPublicDir: false,
    lib: {
      entry,
      formats: ['es'],
      fileName: () => 'bpmn-editor.js',
      cssFileName: 'style',
    },
    // React comes from the host. Everything else is bundled.
    rollupOptions: { external: [/^react($|\/)/, /^react-dom($|\/)/] },
  },
});
