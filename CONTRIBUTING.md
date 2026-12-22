# Contributing Guidelines

Thank you for your interest in contributing to **PocketOffline — Cloud Dynasty**!

## How to Contribute

1. Fork the repository.
2. Clone your fork locally.
3. Create a new branch for your change (`git checkout -b feat/your-feature`).
4. Make your changes cleanly inside the existing modular structure.
5. Test your changes (`npm run test:unit` and `npm test`, plus `node --check` on modified JS files).
6. Commit your changes with a clear, descriptive message.
7. Open a Pull Request describing what changed and how you verified it.

## Code Guidelines

- Write clean, modular, readable JavaScript ES Modules and semantic CSS.
- Follow existing coding conventions and Cloud Dynasty design tokens (`--cd-*` / `--po-*`).
- Preserve backward compatibility with existing IndexedDB records — always use non-destructive versioned migrations.
- Keep user data safe: escape dynamic HTML (`escapeHtml`), validate URLs and attachments, and never place API secrets in `public/`.
- Add comments where behavior is non-obvious.
- Update documentation (`README.md`, `FAQ.md`, `docs/ARCHITECTURE.md`) and bump the Service Worker cache name in `public/sw.js` when cached shell files change.
- Test before submitting changes.

## Reporting Issues

Use GitHub Issues to report bugs or suggest features. For bugs, please use the template at [`.github/ISSUE_TEMPLATE/bug_report.md`](.github/ISSUE_TEMPLATE/bug_report.md).

Thank you for helping improve PocketOffline!
