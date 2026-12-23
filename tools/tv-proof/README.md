# TV player proof

Phase 1 proof for [ADR-0014](../../docs/decisions/0014-lightweight-tv-player.md): a lightweight player for old TV browsers, controlled from a phone. Not part of the product and never deployed. Remove it when the real player replaces it.

1. Put the TV, the phone and this computer on the same Wi-Fi.
2. Run `pnpm db:start`, then `pnpm tv-proof`.
3. Open the TV address in the TV's own browser, and the phone address on a phone.
4. Press **Start** on the TV. Each word should begin filling exactly on its beep.
5. Press **Pause** and **Play** on the phone. The TV should respond at once and say "Last command came live".
6. Let the song finish (24 seconds). Results are saved in `tools/tv-proof/results/`.

`make-media.sh` generates the beeps. There is no commercial content.
