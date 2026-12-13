import Leaflet from 'leaflet'
import TreeMap from '../../src/components/TreeMap.jsx'
import Map from '../../src/pages/Map.jsx'
import { interceptApi, maple, mountPage, oak } from './helpers.jsx'

const stylesheet = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'
const tiles = 'https://tile.openstreetmap.org/**'

function serveTiles() {
  return cy.intercept('GET', tiles, {
    headers: { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' },
    body: '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"></svg>',
  })
}

beforeEach(() => {
  cy.window().then((win) => {
    win.L = Leaflet
  })
  cy.readFile('node_modules/leaflet/dist/leaflet.css').then((body) => {
    cy.intercept('GET', stylesheet, {
      headers: {
        'Content-Type': 'text/css',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'no-store',
      },
      body,
    })
  })
  serveTiles()
})

describe('TreeMap', () => {
  it('shows a map-loading error and retries a failed stylesheet request', () => {
    cy.intercept(
      { method: 'GET', url: stylesheet, times: 1 },
      { forceNetworkError: true },
    )
    cy.mount(<TreeMap trees={[]} />)
    cy.get('[role="alert"]').should(
      'contain.text',
      'Cannot load the interactive map',
    )
    cy.contains('button', 'Try again').click()
    cy.get('.leaflet-control-zoom-in').should('be.visible')
    cy.get('[role="alert"]').should('not.exist')
    cy.get('.tree-marker').should('not.exist')
  })

  it('groups coincident coordinates and opens the selected planting popup', () => {
    const coincident = { ...maple, coordinates: oak.coordinates }
    cy.mount(<TreeMap trees={[oak, coincident]} selectedId={maple.id} />)
    cy.get('[aria-label="Interactive tree map of Ukraine"]').should(
      'be.visible',
    )
    cy.get('.tree-marker').should('have.length', 1).and('contain.text', '6')
    cy.get('.leaflet-popup-content')
      .should('contain.text', 'Oak · 1')
      .and('contain.text', 'Maple · 5 trees')
      .and('contain.text', 'Demo contribution: 750 UAH')
  })

  it('warns when tiles fail and can redraw them', () => {
    cy.intercept('GET', tiles, { forceNetworkError: true })
    cy.mount(<TreeMap trees={[]} />)
    cy.contains('[role="status"]', 'Map tiles are unavailable.').should(
      'be.visible',
    )
    serveTiles().as('redrawnTile')
    cy.contains('button', 'Reload tiles').click()
    cy.wait('@redrawnTile').its('response.statusCode').should('eq', 200)
    cy.contains('Map tiles are unavailable.').should('not.exist')
  })
})

describe('Map page', () => {
  it('selects a planting from the URL and updates the result and map when filtered', () => {
    interceptApi('GET', '/trees', { body: [oak, maple] }).as('trees')
    mountPage(<Map />, { route: '/map?tree=' + maple.id })
    cy.wait('@trees')
    cy.contains('h1', 'Tree map').should('be.visible')
    cy.contains('6 trees in 2 planting groups').should('be.visible')
    cy.contains('Showing selected Maple planting.').should('be.visible')
    cy.get('.tree-marker').should('have.length', 2)
    cy.get('[name="species"]').select('Oak')
    cy.contains('The selected planting is hidden by your filters.').should(
      'be.visible',
    )
    cy.get('.tree-marker').should('have.length', 1)
    cy.get('[name="search"]').type('missing')
    cy.contains('No trees match your filters.').should('be.visible')
    cy.get('.tree-marker').should('not.exist')
    cy.contains('button', 'Clear selected planting').click()
    cy.contains('The selected planting is hidden by your filters.').should(
      'not.exist',
    )
  })

  it('retries a failed list request and reports an unknown selected ID', () => {
    interceptApi('GET', '/trees', {
      statusCode: 503,
      body: { message: 'Map records unavailable' },
    })
    mountPage(<Map />, { route: '/map?tree=missing' })
    cy.get('[role="alert"]').should('contain.text', 'Map records unavailable')
    interceptApi('GET', '/trees', { body: [oak] }).as('retry')
    cy.contains('button', 'Try again').click()
    cy.wait('@retry')
    cy.contains('The requested planting was not found.').should('be.visible')
    cy.get('.tree-marker').should('have.length', 1)
    cy.get('.tree-marker').click()
    cy.get('.leaflet-popup-content').should(
      'contain.text',
      'Planting date: 23 May 2025',
    )
  })
})
