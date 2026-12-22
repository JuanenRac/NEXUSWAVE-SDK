# Changelog

## [Unreleased]

- READMEs regenerated from the shared source: the description now also mentions the audio chain status.
- The project manifest states its level of evidence (`evidence`: `none`, nothing has been shown to work on a bench or in use) and whether the repository depends on hardware (`hardware_bound`: `false`).

### Added

- `chain()` in both clients reads `GET /api/v1/chain` strictly: a node with a missing or extra field, a value out of range or a wrong type is left out, and an answer that is not a chain status is refused. Checked only against a stand-in server in simulation; the examples are `examples/chain.py` and `examples/chain.ts`.
- Both clients raise a typed error (`NexuswaveError`) that carries the HTTP status and the error code the server gave, such as `unauthorized` or `rejected`, instead of a bare failure.
- `make_envelope` (Python) and `makeEnvelope` (TypeScript) build a message with the schema version, a new message id and the time, and refuse a channel, a source or a timestamp the server would reject. Checked only against the server contract in simulation.

### Changed

- The banner has the same composition as in the sister ecosystem: the emblem on the left, the name, the group and the technologies.
- The name and e-mail of the author are now in the file headers and in an author section of the README in the eight languages.
- The shared validator requires `evidence` and `hardware_bound` in the project manifest.
- The workflows use the newer pinned versions of the actions they call.

## [0.0.1]

- Repository skeleton: manifest, documentation in eight languages, shared checks and CI.
- Client libraries of the API: first minimal structure with its tests.
