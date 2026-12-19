# syntax

A small compiler that turns `.syn` files into HTML, CSS and JavaScript, with a live playground.

> **Status:** skeleton only. The parser, validator and generator are stubs, so `compile()` returns empty output.

## Getting started

```sh
npm install
npm run dev
```

## Scripts

| Script              | What it does                        |
| ------------------- | ----------------------------------- |
| `npm run dev`       | Start the playground                |
| `npm run build`     | Type-check and build the playground |
| `npm test`          | Run the tests once                  |
| `npm run typecheck` | Type-check without building         |

## Layout

- `src/compiler/`: `parser` (text to AST), `validator` (errors with line numbers), `generator` (AST to HTML, CSS, JS), `types`, and `index` (the `compile(source)` entry)
- `src/playground/`: editor and live preview
- `examples/`: Counter, Todo and Profile `.syn` programs, each with the hand-written `.expected.html` the compiler should aim for
- `tests/`: Vitest tests
# syntax-hackathon
