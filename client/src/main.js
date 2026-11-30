import { createApp } from 'vue';
import { createPinia } from 'pinia';
import App from './App.vue';

// Fonts are bundled with the app instead of loaded from Google Fonts,
// so the page makes no outside requests. Only the weights the design uses.
import '@fontsource/ibm-plex-sans/400.css';
import '@fontsource/ibm-plex-sans/500.css';
import '@fontsource/ibm-plex-sans/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './style.css';

createApp(App).use(createPinia()).mount('#app');
