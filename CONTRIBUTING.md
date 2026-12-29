# Contributing to Voispr

Thank you for helping build **Voispr**! Please read [`AGENT.md`](./AGENT.md), [`DESIGN.md`](./DESIGN.md), and [`ARCHITECTURE.md`](./ARCHITECTURE.md) before opening a pull request.

## Non-Negotiable Guardrails

Every PR must preserve these six core invariants:

1. **Zero Focus Stealing:** The `pill` window must stay `focusable(false)` and never call `.set_focus()`.
2. **Clipboard Preservation:** Auto-paste must snapshot and restore both text and image clipboards when enabled.
3. **Modifier-Safe Paste:** Release stray PTT modifier keys before simulating `Ctrl+V` / `Cmd+V`.
4. **Offline & Error Recovery:** Never discard recorded audio on API/network failure; persist locally so History Retry works.
5. **Low Resource Footprint:** Target `< 75 MB` idle RAM; close `cpal` mic streams and stop `requestAnimationFrame` loops when `Idle`.
6. **Keychain-Only Secrets:** API keys must live exclusively in OS Keychain (`keyring`), never in plaintext files, SQLite, or frontend state.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with 0 errors
- [ ] `npm run build` succeeds for both `index.html` and `pill.html`
- [ ] `cargo fmt --check` and `cargo clippy --all-targets -- -D warnings` pass
- [ ] `cargo test` passes with unit tests covering new logic
- [ ] No `.env`, API keys, `.db`, or `.wav` files are committed
- [ ] CI (`.github/workflows/ci.yml`) is green across Windows and Ubuntu

## License

By contributing, you agree that your contributions will be licensed under the MIT License.
