import { defineConfig } from 'cypress'
import registerCoverage from '@cypress/code-coverage/task'
import istanbul from 'vite-plugin-istanbul'
import { cypressFrontendPort } from './cypress/servers.js'

const componentCoverage = process.env.COMPONENT_COVERAGE === '1'

export default defineConfig({
  component: {
    specPattern: 'cypress/component/**/*.cy.jsx',
    supportFile: 'cypress/support/component.jsx',
    indexHtmlFile: 'cypress/support/component-index.html',
    devServer: {
      framework: 'react',
      bundler: 'vite',
      viteConfig: {
        define: {
          'import.meta.env.VITE_API_URL': JSON.stringify('/__component_api'),
        },
        ...(componentCoverage && {
          plugins: [istanbul()],
          build: { sourcemap: true },
        }),
      },
    },
    setupNodeEvents(on, config) {
      config.expose.coverage = componentCoverage
      if (componentCoverage) {
        config.expose.codeCoverage = { expectFrontendCoverageOnly: true }
        registerCoverage(on, config)
      }
      return config
    },
  },
  e2e: {
    baseUrl: `http://127.0.0.1:${cypressFrontendPort}`,
    setupNodeEvents(on) {
      on('before:browser:launch', (browser, launchOptions) => {
        if (browser.name === 'electron') {
          launchOptions.preferences.width = 2000
          launchOptions.preferences.height = 1200
        } else {
          launchOptions.args.push(
            '--window-size=2000,1200',
            '--force-device-scale-factor=1',
          )
        }
        return launchOptions
      })
    },
  },
  viewportWidth: 1920,
  viewportHeight: 1080,
  expose: {
    captureLayoutScreenshots: process.env.CAPTURE_LAYOUT_SCREENSHOTS === '1',
  },
  trashAssetsBeforeRuns: false,
  video: false,
})
