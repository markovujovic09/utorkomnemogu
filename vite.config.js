import { defineConfig } from 'vite'
import { phpBackend } from './server/vite-php.js'

export default defineConfig({
  plugins: [phpBackend()],
  server: { fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/.data/**', '**/server/php/**'] } },
})
