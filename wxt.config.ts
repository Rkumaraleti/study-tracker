import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({ plugins: [tailwindcss()] }),
  manifest: {
    name: 'Study Tracker',
    description: 'Local-first study planner with a zero-drift focus timer.',
    permissions: ['storage', 'unlimitedStorage', 'alarms', 'tabs', 'idle'],
    action: {},
  },
});
