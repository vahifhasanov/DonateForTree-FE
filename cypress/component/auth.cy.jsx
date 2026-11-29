import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { getToken, saveToken } from '../../src/api/client.js'
import AuthProvider from '../../src/context/AuthProvider.jsx'
import { useAuth } from '../../src/hooks/useAuth.js'
import Auth from '../../src/pages/Auth.jsx'
import { gardener, interceptApi, mountPage } from './helpers.jsx'

const token = 'component-session'
const password = 'Example123!'

function enterCredentials(email = gardener.email) {
  cy.get('input[name="email"]').type(email)
  cy.get('input[name="password"]').type(password)
}

function SessionDetails() {
  const { user, status, error, retry, logout } = useAuth()
  return (
    <>
      <p role="status">
        {status === 'loading' ? 'Restoring session' : user?.name || 'Guest'}
      </p>
      {error && <p role="alert">{error}</p>}
      <button onClick={retry}>Retry session</button>
      <button onClick={() => logout().catch(() => {})}>End session</button>
    </>
  )
}

describe('Auth', () => {
  it('logs in with normalized credentials and resumes the requested route', () => {
    interceptApi('POST', '/auth/login', {
      body: { user: gardener, token },
      delay: 500,
    }).as('login')
    cy.mount(
      <MemoryRouter
        initialEntries={[{ pathname: '/login', state: { from: '/plant' } }]}
      >
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Auth />} />
            <Route path="/plant" element={<h1>Requested planting page</h1>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    cy.contains('h1', 'Welcome').should('be.visible')
    cy.get('input[name="name"]').should('not.exist')
    enterCredentials('GARDENER@EXAMPLE.COM')
    cy.contains('button[type="submit"]', 'Log in').click()
    cy.contains('button', 'Please wait…').should('be.disabled')
    cy.wait('@login').its('request.body').should('deep.equal', {
      email: gardener.email,
      password,
    })
    cy.contains('h1', 'Requested planting page').should('be.visible')
    cy.window()
      .its('localStorage')
      .invoke('getItem', 'donatefortree.session')
      .should('eq', token)
  })

  it('validates password confirmation and sends trimmed registration fields', () => {
    interceptApi('POST', '/auth/register', {
      statusCode: 201,
      body: { user: gardener, token },
    }).as('signup')
    cy.mount(
      <MemoryRouter initialEntries={['/signup']}>
        <AuthProvider>
          <Routes>
            <Route path="/signup" element={<Auth signup />} />
            <Route path="/trees" element={<h1>My new collection</h1>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    )
    cy.contains('h1', 'Join').should('be.visible')
    cy.get('input[name="name"]').type('  Test Gardener  ')
    enterCredentials('GARDENER@EXAMPLE.COM')
    cy.get('[name="confirm-password"]').type('Another123!')
    cy.contains('button', 'Create account').click()
    cy.get('[role="alert"]').should('have.text', 'Passwords do not match.')
    cy.get('@signup.all').should('have.length', 0)
    cy.get('[name="confirm-password"]').clear().type(password)
    cy.contains('button', 'Create account').click()
    cy.wait('@signup').its('request.body').should('deep.equal', {
      name: gardener.name,
      email: gardener.email,
      password,
    })
    cy.contains('h1', 'My new collection').should('be.visible')
  })

  it('shows a login error and lets the user submit again', () => {
    interceptApi('POST', '/auth/login', {
      statusCode: 401,
      body: { message: 'Incorrect email or password.' },
    }).as('denied')
    cy.mount(
      <MemoryRouter>
        <AuthProvider>
          <Auth />
        </AuthProvider>
      </MemoryRouter>,
    )
    enterCredentials()
    cy.contains('button[type="submit"]', 'Log in').click()
    cy.wait('@denied')
    cy.get('[role="alert"]').should('have.text', 'Incorrect email or password.')
    cy.get('button[type="submit"]').should('be.enabled')
    cy.get('input[name="email"]').should('have.value', gardener.email)
  })

  it('opens and closes the password recovery dialog', () => {
    mountPage(<Auth />)
    cy.contains('button', 'FORGOT PASSWORD?').click()
    cy.get('dialog[open]')
      .should('be.visible')
      .within(() => {
        cy.contains('h2', 'Password recovery').should('be.visible')
        cy.contains('button', 'Close').click()
      })
    cy.get('dialog').should('not.have.attr', 'open')
  })

  it('shows a session loading state and a retryable error', () => {
    const retry = cy.spy().as('retry')
    mountPage(<Auth />, { auth: { status: 'loading' } })
    cy.contains('[role="status"]', 'Loading…').should('be.visible')
    cy.get('form').should('not.exist')
    mountPage(<Auth />, { auth: { error: 'Session check failed', retry } })
    cy.get('[role="alert"]').should('contain.text', 'Session check failed')
    cy.contains('button', 'Try again').click()
    cy.get('@retry').should('have.been.calledOnce')
  })
})

describe('AuthProvider', () => {
  it('restores a saved session and clears it on logout even if the request fails', () => {
    saveToken(token)
    interceptApi('GET', '/auth/me', { body: gardener, delay: 400 }).as(
      'restore',
    )
    interceptApi('POST', '/auth/logout', {
      statusCode: 503,
      body: { message: 'Service unavailable' },
    }).as('logout')
    cy.mount(
      <AuthProvider>
        <SessionDetails />
      </AuthProvider>,
    )
    cy.get('[role="status"]').should('have.text', 'Restoring session')
    cy.wait('@restore')
      .its('request.headers.authorization')
      .should('eq', 'Bearer ' + token)
    cy.get('[role="status"]').should('have.text', gardener.name)
    cy.contains('button', 'End session').click()
    cy.wait('@logout')
      .its('request.headers.authorization')
      .should('eq', 'Bearer ' + token)
    cy.get('[role="status"]').should('have.text', 'Guest')
    cy.then(() => expect(getToken()).to.equal(''))
  })

  it('retains a token after a server error and retries session restoration', () => {
    saveToken(token)
    interceptApi('GET', '/auth/me', {
      statusCode: 503,
      body: { message: 'Session service unavailable' },
    })
    cy.mount(
      <AuthProvider>
        <SessionDetails />
      </AuthProvider>,
    )
    cy.get('[role="alert"]').should('have.text', 'Session service unavailable')
    cy.then(() => expect(getToken()).to.equal(token))
    interceptApi('GET', '/auth/me', { body: gardener }).as('retry')
    cy.contains('button', 'Retry session').click()
    cy.wait('@retry')
    cy.get('[role="status"]').should('have.text', gardener.name)
    cy.get('[role="alert"]').should('not.exist')
  })

  it('clears an expired token and presents a guest session', () => {
    saveToken(token)
    interceptApi('GET', '/auth/me', {
      statusCode: 401,
      body: { message: 'Expired' },
    }).as('expired')
    cy.mount(
      <AuthProvider>
        <SessionDetails />
      </AuthProvider>,
    )
    cy.wait('@expired')
    cy.get('[role="status"]').should('have.text', 'Guest')
    cy.get('[role="alert"]').should('not.exist')
    cy.then(() => expect(getToken()).to.equal(''))
  })
})
