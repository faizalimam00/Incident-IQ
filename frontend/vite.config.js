import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('@react-three') || id.includes('/three/')) return 'three-vendor'
          if (id.includes('@mui') || id.includes('@emotion')) return 'mui-vendor'
          if (id.includes('framer-motion')) return 'motion-vendor'
          if (id.includes('recharts')) return 'charts-vendor'
          if (id.includes('gsap')) return 'gsap-vendor'
          if (id.includes('react')) return 'react-vendor'
          return undefined
        },
      },
    },
  },
})
