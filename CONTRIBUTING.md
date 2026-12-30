# Contributing

Bug reports and pull requests are welcome.

- **A bug**: say your Hermes version, your theme (light or dark), and paste `hermes cuttlefish doctor`. A screenshot helps. Check both for private text first: `doctor` prints paths and rejected config values.
- **A change**: `make setup`, then `make test` must pass. It needs Node 24 or later and Python 3.12 or later.
- `desktop/plugin.js` is generated. Edit `desktop/src`, run `make build`, and commit both.
- A new behaviour starts in the [acceptance contract](contract/README.md): write the test that fails, then the code.
- `desktop/src/domain` stays pure: no SDK, DOM, clock or randomness.
- The plugin paints behind the conversation and nowhere else. It never sends or logs prompt, command or error text.

By contributing you agree that your work is released under the [MIT license](LICENSE).
