import { Route, Routes, useLocation } from 'react-router-dom'
import App from '../../src/App.jsx'
import Footer from '../../src/components/Footer.jsx'
import Header from '../../src/components/Header.jsx'
import ProtectedRoute from '../../src/components/ProtectedRoute.jsx'
import NotFound from '../../src/pages/NotFound.jsx'
import { gardener, interceptApi, mountPage } from './helpers.jsx'

describe('Header', () => {
  it('renders guest actions and marks the current route', () => {
    mountPage(<Header />, { route: '/map' })
    cy.get('a[aria-current="page"]').should('have.text', 'map')
    cy.contains('nav a', /^login$/).should('have.attr', 'href', '/login')
    cy.contains('nav a', /^sign up$/).should('have.attr', 'href', '/signup')
    cy.get('summary').should('not.exist')
  })

  it('opens and closes the mobile menu and restores focus on Escape', () => {
    cy.viewport(390, 844)
    mountPage(<Header />)
    cy.get('nav').should('not.be.visible')
    cy.contains('button', 'Menu')
      .click()
      .should('have.attr', 'aria-expanded', 'true')
    cy.get('nav').should('be.visible').trigger('keydown', { key: 'Escape' })
    cy.get('nav').should('not.be.visible')
    cy.focused().should('have.attr', 'aria-expanded', 'false')
  })

  it('shows the user profile and disables logout while it is pending', () => {
    let finishLogout
    const logout = cy
      .stub()
      .callsFake(
        () =>
          new Cypress.Promise((resolve) => {
            finishLogout = resolve
          }),
      )
      .as('logout')
    mountPage(<Header />, { auth: { user: gardener, logout } })
    cy.contains('summary', gardener.name).click()
    cy.contains('button', 'Log out').click()
    cy.contains('button', 'Logging out…').should('be.disabled')
    cy.get('@logout').should('have.been.calledOnce')
    cy.then(() => finishLogout())
    cy.contains('button', 'Log out').should('be.enabled')
  })
})

describe('Footer', () => {
  it('renders the home and project links and keeps placeholder icons decorative', () => {
    mountPage(<Footer />)
    cy.get('footer a[aria-label="DonateForTree home"]').should(
      'have.attr',
      'href',
      '/',
    )
    cy.get('a[aria-label="GitHub"]').should(
      'have.attr',
      'href',
      'https://github.com/vahifhasanov/DonateForTree-FE',
    )
    cy.get('a[aria-label="Figma"]').should('have.attr', 'target', '_blank')
    cy.get('[title="YouTube · demo icon"] img').should('have.attr', 'alt', '')
    cy.contains('footer', 'Laboratory project').should('be.visible')
  })
})

function LoginDestination() {
  const { state } = useLocation()
  return <p>Sign in to continue to {state?.from}</p>
}

describe('ProtectedRoute', () => {
  const privatePage = (
    <ProtectedRoute>
      <p>Private collection</p>
    </ProtectedRoute>
  )

  it('redirects guests and passes the full requested path to login', () => {
    mountPage(
      <Routes>
        <Route path="/trees" element={privatePage} />
        <Route path="/login" element={<LoginDestination />} />
      </Routes>,
      { route: '/trees?year=2025' },
    )
    cy.contains('Sign in to continue to /trees?year=2025').should('be.visible')
    cy.contains('Private collection').should('not.exist')
  })

  it('shows loading and a retryable session error instead of private content', () => {
    const retry = cy.spy().as('retry')
    mountPage(privatePage, { auth: { status: 'loading' } })
    cy.contains('[role="status"]', 'Loading…').should('be.visible')
    cy.contains('Private collection').should('not.exist')
    mountPage(privatePage, { auth: { error: 'Session unavailable', retry } })
    cy.contains('[role="alert"]', 'Session unavailable').should('be.visible')
    cy.contains('button', 'Try again').click()
    cy.get('@retry').should('have.been.calledOnce')
  })

  it('renders private content for an authenticated user', () => {
    mountPage(privatePage, { auth: { user: gardener } })
    cy.contains('Private collection').should('be.visible')
  })
})

describe('App and NotFound', () => {
  it('switches routes, sets the title and focuses the main content', () => {
    interceptApi('GET', '/trees', { body: [] }).as('trees')
    mountPage(<App />)
    cy.wait('@trees')
    cy.get('a[href="#main"]').should('exist')
    cy.get('header a[href="/login"]').click()
    cy.contains('h1', 'Welcome').should('be.visible')
    cy.title().should('eq', 'Log in · DonateForTree')
    cy.focused().should('have.id', 'main')
    cy.get('header a[href="/signup"]').click()
    cy.contains('h1', 'Join').should('be.visible')
    cy.title().should('eq', 'Sign up · DonateForTree')
  })

  it('sends an unknown route to the localized 404 page', () => {
    mountPage(<App />, { route: '/unknown' })
    cy.title().should('contain', '404')
    cy.contains('h1', 'Сторінку не знайдено').should('be.visible')
  })

  it('renders the 404 component with a route back to the home page', () => {
    mountPage(
      <Routes>
        <Route path="/missing" element={<NotFound />} />
        <Route path="/" element={<h1>Home</h1>} />
      </Routes>,
      { route: '/missing' },
    )
    cy.get('section[lang="uk"]').should('contain.text', '404')
    cy.contains('a', 'Повернутися на головну').click()
    cy.contains('h1', 'Home').should('be.visible')
  })
})
