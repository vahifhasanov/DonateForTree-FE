# Lab 7: Express backend with MySQL

Pull Request [#6](https://github.com/vahifhasanov/DonateForTree-FE/pull/6)
uses `lab7` as its head branch.

- Connect the Express API to MySQL with a `mysql2/promise` pool and parameterized
  queries. Add the InnoDB schema, foreign keys, unique constraints and indexes.
- Import existing JSON users and plantings in a transaction. Preserve IDs,
  bcrypt and scrypt credentials, coordinates and planting request keys.
- Preserve the API responses and Bearer-session behavior. A unique constraint
  and transaction handle concurrent planting retries and retries after restart.
- Use dedicated MySQL schemas for Vitest and Cypress. Document setup,
  migration and Workbench verification in the README and lab report.
