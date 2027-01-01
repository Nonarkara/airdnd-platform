import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import fs from 'fs'
import path from 'path'
import { PAGE_FILES } from './src/lib/routes.js'
import { ESSAYS, essayPath, withMeta } from './src/essays/index.js'

/**
 * public/ without the photo archives. Vite would copy all of it and leave us to
 * delete most of it again: thousands of files on the station's hard disk, which
 * once took a build to nearly an hour. Only the images the snapshots name (and
 * the mockups) are copied.
 */
function copyPublic() {
  let from = 'public'
  let outDir = 'dist'
  return {
    name: 'copy-public-without-archives',
    apply: 'build',
    configResolved(config) {
      from = config.publicDir
      outDir = path.resolve(config.root, config.build.outDir)
    },
    closeBundle() {
      const archives = ['images', 'photos', 'posters']
      for (const name of fs.readdirSync(from)) {
        if (!archives.includes(name)) fs.cpSync(path.join(from, name), path.join(outDir, name), { recursive: true })
      }

      const wanted = new Set()
      for (const snapshot of ['data.json', 'feed.json']) {
        const file = path.join(from, snapshot)
        if (!fs.existsSync(file)) continue
        try {
          for (const item of JSON.parse(fs.readFileSync(file, 'utf8'))) {
            for (const url of [item.imageUrl, item.displayPrimaryPhoto, ...(item.photoUrls || []), ...(item.allPhotoUrls || [])]) {
              if (typeof url !== 'string' || !url.startsWith('/')) continue
              const rel = path.normalize(url.slice(1))
              if (rel.startsWith(`images${path.sep}`)) wanted.add(rel)
            }
          }
        } catch (e) {
          console.warn('Failed to parse for active images:', file, e)
        }
      }

      let copied = 0
      for (const rel of wanted) {
        const source = path.join(from, rel)
        if (!fs.existsSync(source)) continue
        fs.mkdirSync(path.dirname(path.join(outDir, rel)), { recursive: true })
        fs.copyFileSync(source, path.join(outDir, rel))
        copied += 1
      }
      const mockups = path.join(from, 'images', 'mockups')
      if (fs.existsSync(mockups)) fs.cpSync(mockups, path.join(outDir, 'images', 'mockups'), { recursive: true })
      console.log(`[public] copied ${copied} referenced images`)
    },
  }
}

// See PAGE_FILES for why the addresses need files of their own.
function pageFiles() {
  let outDir = 'dist'
  return {
    name: 'page-files',
    apply: 'build',
    configResolved(config) { outDir = path.resolve(config.root, config.build.outDir) },
    closeBundle() {
      for (const page of PAGE_FILES) {
        const file = path.join(outDir, `${page}.html`)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.copyFileSync(path.join(outDir, 'index.html'), file)
      }
      const index = fs.readFileSync(path.join(outDir, 'index.html'), 'utf8')
      for (const essay of ESSAYS) {
        const file = path.join(outDir, `${essayPath(essay)}.html`)
        fs.mkdirSync(path.dirname(file), { recursive: true })
        fs.writeFileSync(file, withMeta(index, essay))
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), copyPublic(), pageFiles()],
  build: {
    copyPublicDir: false, // copyPublic() does it
    rollupOptions: {
      output: {
        // The single main chunk had grown past 1MB (gzip 318KB) and delayed
        // first paint ~4s on every page. Vendor frameworks load as parallel
        // cacheable chunks instead.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('firebase')) return 'vendor-firebase';
          if (id.includes('leaflet')) return 'vendor-leaflet';
          if (id.includes('react')) return 'vendor-react';
          return undefined;
        },
      },
    },
  },
})
