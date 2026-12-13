describe('Authentication and form validation', () => {
  it('denies access to the private collection after a rejected login', () => {
    cy.intercept('POST', '**/auth/login').as('login')
    cy.visit('/trees')
    cy.location('pathname').should('eq', '/login')

    cy.get('[name="email"]').type('demo@example.com')
    cy.get('[name="password"]').type('IncorrectPassword123!')
    cy.contains('form button', /^Log in$/).click()

    cy.wait('@login').its('response.statusCode').should('eq', 401)
    cy.contains('[role="alert"]', 'Incorrect email or password.').should(
      'be.visible',
    )
    cy.location('pathname').should('eq', '/login')
    cy.window()
      .its('localStorage')
      .invoke('getItem', 'donatefortree.session')
      .should('be.null')
  })

  it('blocks registration when password confirmation does not match', () => {
    cy.intercept('POST', '**/auth/register').as('register')
    cy.visit('/signup')

    cy.get('[name="name"]').type('Test Gardener')
    cy.get('[name="email"]').type('invalid-signup@example.com')
    cy.get('[name="password"]').type('Example123!')
    cy.get('[name="confirm-password"]').type('Different123!')
    cy.contains('form button', 'Create account').click()

    cy.contains('[role="alert"]', 'Passwords do not match.').should(
      'be.visible',
    )
    cy.get('@register.all').should('have.length', 0)
  })
})
