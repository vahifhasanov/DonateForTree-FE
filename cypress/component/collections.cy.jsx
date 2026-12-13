import { saveToken } from '../../src/api/client.js'
import Home from '../../src/pages/Home.jsx'
import Trees from '../../src/pages/Trees.jsx'
import { gardener, interceptApi, maple, mountPage, oak } from './helpers.jsx'

describe('Home', () => {
  it('renders guest links and adds the quantities from the public tree list', () => {
    interceptApi('GET', '/trees', { body: [oak, maple], delay: 400 }).as(
      'trees',
    )
    mountPage(<Home />)
    cy.get('[aria-live="polite"]').should('have.text', '…')
    cy.contains('h1 a', 'LOGIN').should('have.attr', 'href', '/login')
    cy.contains('h1 a', 'REGISTER').should('have.attr', 'href', '/signup')
    cy.wait('@trees')
    cy.get('[aria-live="polite"]').should('have.text', '6')
  })

  it('renders signed-in links and recovers the tree count after a failed request', () => {
    interceptApi('GET', '/trees', {
      statusCode: 503,
      body: { message: 'Unavailable' },
    })
    mountPage(<Home />, { auth: { user: gardener } })
    cy.contains('h1 a', 'MY TREES').should('have.attr', 'href', '/trees')
    cy.contains('h1 a', 'PLANT').should('have.attr', 'href', '/plant')
    cy.contains('button', 'API unavailable · Retry').should('be.visible')
    cy.get('[aria-live="polite"]').should('have.text', '—')
    interceptApi('GET', '/trees', { body: [maple] }).as('retry')
    cy.contains('button', 'API unavailable · Retry').click()
    cy.wait('@retry')
    cy.get('[aria-live="polite"]').should('have.text', '5')
  })
})

describe('Trees', () => {
  const auth = { user: gardener }

  it('loads the private collection, shows totals and groups or filters its cards', () => {
    saveToken('collection-session')
    interceptApi('GET', '/my-trees', { body: [oak, maple] }).as('myTrees')
    mountPage(<Trees />, { auth })
    cy.wait('@myTrees')
      .its('request.headers.authorization')
      .should('eq', 'Bearer collection-session')
    cy.contains('h1', 'My trees').should('be.visible')
    cy.contains('dt', 'Demo trees').siblings('dd').should('have.text', '6')
    cy.contains('dt', 'Demo contributions')
      .siblings('dd')
      .should('have.text', '900 UAH')
    cy.get('article').should('have.length', 2)

    cy.contains('button', 'By region')
      .click()
      .should('have.attr', 'aria-pressed', 'true')
    cy.get('section[aria-label="Kyiv oblast"] article').should(
      'contain.text',
      'Oak',
    )
    cy.contains('button', 'By species').click()
    cy.get('section[aria-label="Maple"] article').should('have.length', 1)
    cy.get('select[name="year"]').select('2025')
    cy.get('article').should('have.length', 1).and('contain.text', 'Oak')
    cy.get('[name="search"]').type('unknown')
    cy.contains('[role="status"]', 'No trees match your filters.').should(
      'be.visible',
    )
    cy.contains('button', 'Reset filters').click()
    cy.get('article').should('have.length', 2)
  })

  it('handles loading and errors, then offers the first planting on an empty response', () => {
    interceptApi('GET', '/my-trees', {
      delay: 450,
      statusCode: 503,
      body: { message: 'Collection unavailable' },
    }).as('initial')
    mountPage(<Trees />, { auth })
    cy.contains('[role="status"]', 'Loading…').should('be.visible')
    cy.wait('@initial')
    cy.get('[role="alert"]').should('contain.text', 'Collection unavailable')
    cy.get('article').should('not.exist')
    interceptApi('GET', '/my-trees', { body: [] }).as('retry')
    cy.contains('button', 'Try again').click()
    cy.wait('@retry')
    cy.contains('You have no trees yet.').should('be.visible')
    cy.contains('a', 'Plant a tree').should('have.attr', 'href', '/plant')
  })
})
