import { MemoryRouter } from 'react-router-dom'
import { AuthContext } from '../../src/context/auth-context.js'

export const gardener = {
  id: 'gardener',
  name: 'Test Gardener',
  email: 'gardener@example.com',
}

export const oak = {
  id: 'oak-2025',
  userId: gardener.id,
  quantity: 1,
  species: 'Oak',
  region: 'kyiv',
  location: 'Kyiv',
  coordinates: [50.45, 30.52],
  total: 150,
  plantedAt: '2025-05-23',
}

export const maple = {
  id: 'maple-2024',
  userId: gardener.id,
  quantity: 5,
  species: 'Maple',
  region: 'lviv',
  location: 'Lviv',
  coordinates: [49.84, 24.03],
  total: 750,
  plantedAt: '2024-03-10',
}

export function mountPage(component, { route = '/', auth = {} } = {}) {
  return cy.mount(
    <MemoryRouter initialEntries={[route]}>
      <AuthContext.Provider
        value={{ user: null, status: 'ready', error: '', ...auth }}
      >
        {component}
      </AuthContext.Provider>
    </MemoryRouter>,
  )
}

export function interceptApi(method, path, response) {
  return cy.intercept(method, '/__component_api' + path, response)
}
