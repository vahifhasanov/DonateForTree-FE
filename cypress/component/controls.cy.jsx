import Button from '../../src/components/Button.jsx'
import FormField from '../../src/components/FormField.jsx'
import PageIntro from '../../src/components/PageIntro.jsx'
import RequestState from '../../src/components/RequestState.jsx'
import TreeCard from '../../src/components/TreeCard.jsx'
import TreeFilters from '../../src/components/TreeFilters.jsx'
import { useTreeFilters } from '../../src/hooks/useTreeFilters.js'
import { maple, mountPage, oak } from './helpers.jsx'

describe('Button', () => {
  it('forwards button props, calls onClick and respects disabled', () => {
    const click = cy.spy().as('click')
    cy.mount(
      <>
        <Button className="example" onClick={click}>
          Continue
        </Button>
        <Button type="submit" disabled>
          Submit
        </Button>
      </>,
    )
    cy.contains('button', 'Continue').should('have.attr', 'type', 'button')
    cy.contains('button', 'Continue').should('have.class', 'example').click()
    cy.get('@click').should('have.been.calledOnce')
    cy.contains('button', 'Submit').should('be.disabled')
    cy.contains('button', 'Submit').should('have.attr', 'type', 'submit')
  })

  it('renders a labeled router link when given a destination', () => {
    mountPage(
      <Button to="/map?tree=oak" aria-label="Open oak">
        Map
      </Button>,
    )
    cy.get('a[aria-label="Open oak"]')
      .should('have.text', 'Map')
      .and('have.attr', 'href', '/map?tree=oak')
  })
})

describe('FormField', () => {
  it('associates its label and toggles password visibility without clearing the value', () => {
    cy.mount(
      <FormField label="Password" name="secret" type="password" required />,
    )
    cy.contains('label', 'Password').then(($label) => {
      cy.get('input[name="secret"]')
        .should('have.id', $label.attr('for'))
        .and('have.attr', 'type', 'password')
      cy.get('input[name="secret"]').should('have.attr', 'required')
    })
    cy.get('input').type('Example123!')
    cy.get('button[aria-label="Show password"]').should(
      'have.attr',
      'type',
      'button',
    )
    cy.get('button[aria-label="Show password"]').click()
    cy.get('input').should('have.attr', 'type', 'text')
    cy.get('input').should('have.value', 'Example123!')
    cy.get('button[aria-label="Hide password"]').should(
      'have.attr',
      'aria-pressed',
      'true',
    )
    cy.get('button[aria-label="Hide password"]').click()
    cy.get('input').should('have.attr', 'type', 'password')
  })

  it('renders supplied options and forwards selection changes', () => {
    const change = cy.spy().as('change')
    cy.mount(
      <FormField
        label="Region"
        name="region"
        defaultValue="kyiv"
        onChange={change}
      >
        <option value="kyiv">Kyiv</option>
        <option value="lviv">Lviv</option>
      </FormField>,
    )
    cy.get('select[name="region"]').should('have.value', 'kyiv')
    cy.get('select').select('Lviv').should('have.value', 'lviv')
    cy.get('@change').should('have.been.calledOnce')
    cy.get('button').should('not.exist')
  })
})

describe('RequestState and PageIntro', () => {
  it('renders the title, description and decorative image from PageIntro', () => {
    cy.mount(<PageIntro title="Collection">Your recorded plantings</PageIntro>)
    cy.contains('h1', 'Collection').should('be.visible')
    cy.contains('p', 'Your recorded plantings').should('be.visible')
    cy.get('img').should('have.attr', 'alt', '')
  })

  it('gives loading priority and lets the user retry an error', () => {
    const retry = cy.spy().as('retry')
    cy.mount(
      <RequestState loading error="Network unavailable" retry={retry} />,
    ).then(({ rerender }) => {
      cy.contains('[role="status"]', 'Loading…').should('be.visible')
      cy.get('[role="alert"]').should('not.exist')
      cy.then(() =>
        rerender(<RequestState error="Network unavailable" retry={retry} />),
      )
      cy.contains('[role="alert"]', 'Network unavailable').should('be.visible')
      cy.contains('button', 'Try again').click()
      cy.get('@retry').should('have.been.calledOnce')
      cy.then(() => rerender(<RequestState />))
      cy.get('.request-state').should('not.exist')
    })
  })

  it('shows an error without a retry button when no callback is supplied', () => {
    cy.mount(<RequestState error="Network unavailable" />)
    cy.get('[role="alert"]').should('contain.text', 'Network unavailable')
    cy.get('button').should('not.exist')
  })
})

describe('TreeCard', () => {
  it('renders planting details, dates and links with an encoded tree ID', () => {
    mountPage(
      <>
        <TreeCard tree={{ ...oak, id: 'oak / 1' }} />
        <TreeCard tree={maple} />
      </>,
    )
    cy.contains('h2', 'Oak · 1 tree').should('be.visible')
    cy.contains('article', 'Kyiv · Kyiv oblast').within(() => {
      cy.get('time').should('have.attr', 'datetime', oak.plantedAt)
      cy.contains('time', '23 May 2025').should('be.visible')
      cy.get('a').should('have.attr', 'href', '/map?tree=oak%20%2F%201')
      cy.contains('Demo planting saved').should('be.visible')
    })
    cy.contains('h2', 'Maple · 5 trees').should('be.visible')
  })
})

function FilterExample() {
  const controls = useTreeFilters([oak, maple])
  return (
    <>
      <TreeFilters controls={controls} />
      <output>
        {controls.filtered.map((tree) => tree.species).join(', ') || 'Empty'}
      </output>
    </>
  )
}

describe('TreeFilters', () => {
  it('combines search, region, species and year and resets all inputs', () => {
    cy.mount(<FilterExample />)
    cy.get('[role="group"][aria-label="Tree filters"]').should('be.visible')
    cy.get('output').should('have.text', 'Oak, Maple')
    cy.get('[name="search"]').type('kyiv')
    cy.get('[name="region"]').select('kyiv')
    cy.get('[name="species"]').select('Oak')
    cy.get('[name="year"]').select('2025')
    cy.get('output').should('have.text', 'Oak')
    cy.get('[name="year"]').select('2024')
    cy.get('output').should('have.text', 'Empty')
    cy.contains('button', 'Reset filters').click()
    cy.get('[role="group"] input, [role="group"] select').each(($field) => {
      expect($field.val()).to.equal('')
    })
    cy.get('output').should('have.text', 'Oak, Maple')
  })
})
