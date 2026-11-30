import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Same as the npm scripts: hide Node's "SQLite is experimental" notice
    // so it doesn't clutter the test output.
    execArgv: ['--disable-warning=ExperimentalWarning'],
  },
});
