import { saveToken } from '../../src/api/client.js'
import Plant from '../../src/pages/Plant.jsx'
import { interceptApi, maple, mountPage, oak } from './helpers.jsx'

describe('Plant', () => {
  it('reviews a selection, allows editing and saves the confirmed planting', () => {
    saveToken('planting-session')
    interceptApi('POST', '/trees', {
      statusCode: 201,
      body: maple,
      delay: 450,
    }).as('save')
    mountPage(<Plant />)
    cy.get('[name="amount"][value="5"]').check({ force: true })
    cy.get('[name="species"][value="Maple"]').check({ force: true })
    cy.get('[name="region"]').select('lviv')
    cy.contains('5 trees × 150 UAH = 750 UAH').should('be.visible')
    cy.contains('button', 'Review planting').click()
    cy.contains('h2', 'Review your planting').should('be.visible')
    cy.get('[name="region"]').should('be.disabled')
    cy.get('@save.all').should('have.length', 0)
    cy.contains('button', 'Edit selection').click()
    cy.get('[name="region"]').should('be.enabled').and('have.value', 'lviv')
    cy.contains('button', 'Review planting').click()
    cy.contains('button', 'Confirm demo planting').click()
    cy.contains('button', 'Saving…').should('be.disabled')
    cy.wait('@save').then(({ request }) => {
      expect(request.body).to.deep.equal({
        quantity: 5,
        species: 'Maple',
        region: 'lviv',
      })
      expect(request.headers.authorization).to.equal('Bearer planting-session')
      expect(request.headers['idempotency-key']).to.match(/^[0-9a-f-]{36}$/)
    })
    cy.contains('h2', 'Demo planting saved!').should('be.visible')
    cy.contains('a', 'View on map').should(
      'have.attr',
      'href',
      '/map?tree=' + maple.id,
    )
    cy.contains('a', 'My trees').should('have.attr', 'href', '/trees')
    cy.contains('button', 'Plant more trees').click()
    cy.contains('button', 'Review planting').should('be.enabled')
  })

  it('validates custom amounts and converts a valid amount to trees', () => {
    mountPage(<Plant />)
    cy.get('[aria-label="Custom amount in UAH"]').should('be.disabled')
    cy.get('[name="amount"][value="custom"]').check({ force: true })
    cy.get('[aria-label="Custom amount in UAH"]').type('200')
    cy.contains('Custom amount must be a multiple of 150 UAH.').should(
      'be.visible',
    )
    cy.contains('button', 'Review planting').click()
    cy.contains('h2', 'Review your planting').should('not.exist')
    cy.get('[aria-label="Custom amount in UAH"]').clear().type('450')
    cy.contains('3 trees × 150 UAH = 450 UAH').should('be.visible')
    cy.contains('button', 'Review planting').click()
    cy.contains('3 Oak trees · Zakarpattia oblast · Total: 450 UAH').should(
      'be.visible',
    )
  })

  it('keeps the confirmation and reuses the idempotency key on retry', () => {
    mountPage(<Plant />)
    cy.get('[name="region"]').select('kyiv')
    interceptApi('POST', '/trees', {
      statusCode: 503,
      body: { message: 'Save unavailable' },
    }).as('failed')
    cy.contains('button', 'Review planting').click()
    cy.contains('button', 'Confirm demo planting').click()
    cy.wait('@failed').its('request.headers.idempotency-key').as('originalKey')
    cy.get('[role="alert"]').should('have.text', 'Save unavailable')
    interceptApi('POST', '/trees', { statusCode: 201, body: oak }).as('retry')
    cy.contains('button', 'Confirm demo planting').click()
    cy.wait('@retry')
      .its('request.headers.idempotency-key')
      .then((retryKey) => {
        cy.get('@originalKey').should('eq', retryKey)
      })
    cy.contains('h2', 'Demo planting saved!').should('be.visible')
  })
})
