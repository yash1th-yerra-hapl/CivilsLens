# Copilot instructions for CivilsLens

## Codebase knowledge (Graphify)

A Graphify knowledge graph of this repository is built before every task and served by the `graphify` MCP server.

Before reading or changing code:
1. Call `graphify/query_graph` with the task in plain words to find the relevant files, functions and their connections.
2. Before editing a function, class or file, call `graphify/affected` to see what depends on it.
3. Use `graphify/shortest_path` or `graphify/get_neighbors` to trace how components connect.
4. For a broad overview of the architecture, read `graphify-out/GRAPH_REPORT.md`.

Only search files directly when the graph doesn't answer the question.

Never commit anything under `graphify-out/`: it is generated for each task and is ignored by git.

## Project conventions
- Plain Node.js (CommonJS), no build step.
- Run tests with `npm test` (Node's built-in test runner); add or update tests in `test/` for every change.
