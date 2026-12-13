import '@cypress/code-coverage/support'
import { mount } from 'cypress/react'
import { saveToken } from '../../src/api/client.js'
import '../../src/index.css'

Cypress.Commands.add('mount', mount)

beforeEach(() => saveToken(''))
