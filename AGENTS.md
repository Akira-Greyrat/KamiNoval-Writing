# Project conventions

## CodeGraph

When `.codegraph/` exists at the repository root, use CodeGraph before grep, find, or reading files to locate or understand code.

## UI primitives

- Use `radix-ui` Select primitives for all new or reworked dropdown controls in the application. Do not introduce native HTML `<select>` elements for app UI unless native browser behavior is explicitly required and documented in the change.

## Temporary artifacts

- Store task-generated screenshots, browser captures, diagnostic exports, and other temporary files under the repository-local `.tmp/` directory. Do not place task-generated temporary artifacts on the C: drive.
- Remove disposable intermediate artifacts before completing a task. Keep only the final verification assets that are still useful for review.
