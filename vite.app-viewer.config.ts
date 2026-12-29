import { defineConfig, type Plugin } from 'vite'

/** Puts the script inside the page, so the app can open it from its own files, without a server. */
const oneFile: Plugin = {
  name: 'one-file',
  enforce: 'post',
  generateBundle(_, bundle) {
    const page = Object.values(bundle).find((file) => file.fileName.endsWith('.html'))
    if (page?.type !== 'asset') throw new Error('No page was built')
    for (const [name, file] of Object.entries(bundle)) {
      if (file.type !== 'chunk') continue
      // Inline code runs in place, so it goes after the element that it fills.
      page.source = String(page.source)
        .replace(/\s*<script\b[^>]*\bsrc=[^>]*><\/script>/, '')
        .replace('</body>', () => `<script type="module">${file.code.replaceAll('</script', '<\\/script')}</script>\n  </body>`)
      delete bundle[name]
    }
    if (Object.keys(bundle).length !== 1) throw new Error('The page needs other files')
  },
}

export default defineConfig({
  root: 'src/app-viewer',
  base: './',
  publicDir: false,
  plugins: [oneFile],
  resolve: { alias: { '@': `${import.meta.dirname}/src` } },
  build: {
    outDir: `${import.meta.dirname}/dist-app-viewer`,
    emptyOutDir: true,
    modulePreload: false,
  },
})
