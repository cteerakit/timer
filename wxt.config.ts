import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  hooks: {
    'build:manifestGenerated': (_wxt, manifest) => {
      if (!manifest.content_scripts?.length) {
        delete manifest.content_scripts;
      }
    },
  },
  manifest: {
    name: 'Floating Timer',
    description: 'A draggable countdown timer that floats over any webpage. Toggle it with a keyboard shortcut.',
    permissions: ['storage', 'scripting', 'activeTab', 'webNavigation'],
    action: {
      default_icon: {
        16: 'icon-16.png',
        32: 'icon-32.png',
        48: 'icon-48.png',
      },
    },
    commands: {
      'toggle-timer': {
        suggested_key: {
          default: 'Ctrl+Shift+Period',
          mac: 'Ctrl+Shift+Period',
        },
        description: 'Show or hide the floating timer',
      },
    },
    web_accessible_resources: [
      {
        resources: ['overlay.html', 'assets/*', 'chunks/*'],
        matches: ['<all_urls>'],
      },
    ],
    browser_specific_settings: {
      gecko: {
        id: 'floating-timer@cteerakit.github.io',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
});
