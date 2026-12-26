import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api/bestsellers': {
        target: 'https://rss.marketingtools.apple.com',
        changeOrigin: true,
        rewrite: () => '/api/v2/fr/books/top-paid/10/books.json',
      },
      '/api/book-search': {
        target: 'https://itunes.apple.com',
        changeOrigin: true,
        rewrite: (path) => path.replace('/api/book-search', '/search'),
      },
    },
  },
})
