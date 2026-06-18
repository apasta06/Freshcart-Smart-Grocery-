import { build } from 'vite';
import react from '@vitejs/plugin-react';

await build({
  configFile: false,
  root: process.cwd(),
  appType: 'spa',
  plugins: [react()],
});
