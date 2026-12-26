# Changelog

## [Unreleased]

## [0.0.7] - Alarms by language, audio readings and notice channels

- Project manifest: maturity `functional` and evidence `simulator`, shown by the README files and the banner. Tried with automated tests and simulation, not on real hardware.
- Shared project tool: `ctest` runs with `--no-tests=error`, so a test build that registers no test fails instead of passing.
- The changelog is no longer merged with `merge=union`, which left entries repeated or in the wrong section.
- Both clients read the alarms in one of the eight languages (`alarms({ lang })` / `alarms(lang)`) and read and set the language of the alarm messages of the server (`alarmSettings`, `saveAlarmSettings` / `alarm_settings`, `save_alarm_settings`).
- Both clients read the readings of audio from the network, the two paths included, and switch the path alarm (`network`, `saveNetworkSettings` / `network`, `save_network_settings`). Two real paths have not been tried.
- Both clients set up and test the e-mail and Telegram channels of the server and send a report by them (`noticeChannels`, `saveNoticeChannels`, `testNotice`, `sendReport` and their Python names). Tried against stand-in servers only.

## [0.0.6] - Clients for pairing and emergency warnings

- A server switch lets operators start an emergency alarm or test too (changed by an administrator, off at the factory), with the same confirmation and record. Not checked against receivers.
- Both clients read and change the switches of traffic messages and emergency warnings of RDS (`rdsAlerts`, `saveRdsAlerts`, `endRdsWarning` / `rds_alerts`, `save_rds_alerts`, `end_rds_warning`); `sendRds` / `send_rds` take `confirm` for an alarm or a test, which the client never adds by itself, and the emission log carries the `warnings`. It needs a NEXUSWAVE-SERVER that has these routes; no receiver has been tried.
- Both clients have the calls for pairing a phone by QR and for the discovery switch (`pairingSettings`, `savePairingSettings`, `pairingCode`, `pairingFacts` and their Python names).

## [0.0.5] - Meters, history, node side and RDS clients

- Power types follow the server contract: the report of a node gives `frequency_mhz` and `power_control`, and a power limited to the maximum of the node is told in `limited` (timetable status and answer of `setPower`).
- Both clients send one power setpoint to the node of a transmitter (`setPower` / `set_power`) and read and switch the silence log (`emissionSettings`, `saveEmissionSettings` / `emission_settings`, `save_emission_settings`). The power timetable takes `mute` and `send`, and its answer carries what holds the level, the report of the node and the last order. It needs a NEXUSWAVE-SERVER that has these routes; nothing here switches RF on.
- Node side in both clients: the `transmitter.status` message (`transmitterStatus` / `transmitter_status`), the order `transmitter.power.set` with the reasons a node answers with, and the history kind `transmitter`.
- README (eight languages): the sections on what the repository does today and the number of automated tests are up to date.
- CI: GitHub Actions builds and tests only this repository, on pushes to `main` and on pull requests; the run against the current NEXUSWAVE-SERVER is made on a development machine.
- Both clients read and change how long the server keeps its readings (`historySettings`, `saveHistorySettings` / `history_settings`, `save_history_settings`).
- Both clients read the emission log (`emission`).
- Both clients read and replace the power timetable of a transmitter (`powerSchedule`, `savePowerSchedule` / `power_schedule`, `save_power_schedule`); the server computes it in simulation and sends nothing.
- Both clients handle the live texts of the RDS of a node: the programme, its preview, trying a source and bringing a text to a webhook source (`rdsLive`, `saveRdsLive`, `previewRdsLive`, `testRdsSource`, `pushRdsSourceValue` / `rds_live`, `save_rds_live`, `preview_rds_live`, `test_rds_source`, `push_rds_source_value`).

## [0.0.4] - Meters, history, node side and RDS clients

- Level meters of the chain in both clients: `chain({ meters: true })` / `chain(meters=True)` asks for them, the strict reading accepts the optional `simulated` and `meters` of a node, and the node side can publish them. A NEXUSWAVE-SERVER without them answers as before.
- Both clients read the history of readings of the server (`history`, `nodeHistory` / `node_history`); the simulated mark of each point comes with it. It needs a NEXUSWAVE-SERVER that has these routes.
- Node side in both clients (`NexuswaveNode`): heartbeat, health, capabilities, alarms, chain status, reading the orders sent to the node and answering them, and the MQTT topics. An order that switches RF on says so, an expired or repeated order is not returned, and nothing is carried out by the library.
- Both clients call the liveness route (`health`), so every route of the server has a call.
- Tests against the current NEXUSWAVE-SERVER: a route without a call fails in the TypeScript client too (it already did in the Python one), a new message channel or order name fails as well, and a node of each library talks to the server over HTTP and over a stand-in MQTT broker.
- CodeQL workflow: newer pinned version of the CodeQL action.
- The project manifest and the texts of the README files (eight languages) describe what the repository does today in place of calling it a skeleton.
- README (eight languages): the quick facts give the number of automated tests. The list of repositories includes NEXUSWAVE-IOS.
- Python and TypeScript clients send the RDS settings of a station to an RDS node (`sendRds`, `send_rds`); `rds.apply` is a new name in the list of orders. It needs a NEXUSWAVE-SERVER that has this route.

- Documented in both clients: the server refuses the order `restart` to an operator account (`403 forbidden`); administrators and technicians restart equipment. The server also limits each address to 300 requests a minute by default (`429 rate_limited`).
- README (eight languages): both clients read the history of readings; the number of automated tests.

## [0.0.3] - Clients for accounts, alarms, chains and the server panel
- Python and TypeScript clients cover the audio automation: what is selected now, the schedule and its replacement, the history, the manual override and its release. These calls only select a source and a profile and never switch RF on. They need a NEXUSWAVE-SERVER that has these routes.
- README in eight languages brought up to date with what is on `main`, generated from NEXUSWAVE-DOCS.

- Screenshot of the chain example taken again from a run against the current server (simulated values).

- Fixed (Python client): a refusal whose body was cut short now raises `NexuswaveError` with its status, and a message of the event socket nested too deeply is skipped instead of ending the listening with an error.
- Tests of what every call of the Python client sends and of the cuts and wrong frames of the event socket.
- Python and TypeScript clients cover the main and backup chains: state, events, manual override, release and unlock. These calls only select a leg and never switch RF on. They need a NEXUSWAVE-SERVER that has these routes.
- Python and TypeScript clients cover the alarms of the nodes, the orders to them (an order that switches RF on is only confirmed when the caller says so) and new recovery codes of the second factor.
- A refusal carries the seconds of `Retry-After` when the server sends them (`retryAfterS`, `retry_after_s`).
- Documentation of the client interface, installation, security and tests (`docs/`), with a test that every public call of both clients is documented.

- Python and TypeScript clients cover the server panel: information, logs, diagnostics and the confirmed restart.
- Python and TypeScript clients cover signing in, the own account and its second factor, the accounts, the audit log, backup and restore, and the updates of the server and Studio, with a session or the administrator token (`docs/ACCOUNTS.md`).
- Tests of both clients against a real server, and a check that the client and the server contract have the same routes. CI builds the current `main` of NEXUSWAVE-SERVER.
- README (eight languages): say that both clients can send the read token and listen to the event socket.
- The default port of NEXUSWAVE-SERVER is now 18190 (it was 18090, which another program of the same machine uses); the defaults and examples here follow.
- Screenshots in the eight READMEs, taken from the running software (`docs/screenshots/`); the captions say where the data comes from. The `Screenshots` workflow of NEXUSWAVE-DOCS takes them again.
- Both clients can send the read token of a server set up with `NEXUSWAVE_READ_TOKEN`: the TypeScript client takes it as a fifth constructor argument and the Python client as `read_token`. It is kept in memory, sent only as a bearer header on the read routes (never in the address, never to a redirection) and refused if it cannot travel in a header, without repeating it in the error.
- Both clients can listen to the event socket (`events()`), with the read token when there is one. In TypeScript the token needs Node.js, because a browser cannot add a header to a WebSocket. Tried only against stand-in servers.
- The repository structure figure was drawn again and now shows the `examples/` folder.

## [0.0.2] - First release

- Manual build workflow (`.github/workflows/package-build.yml`): the Python wheel and nexuswave-sdk-<version>.tgz (dist, package.json, LICENSE), with `SHA256SUMS`, a build manifest and a build-provenance attestation. It signs and publishes nothing.

- TypeScript client: the address must be http or https (as in the Python client) and every request ends after a timeout (5 s by default, a fourth constructor argument), so a server that never answers no longer holds the caller for ever. Tests in `tests/client_guards.test.ts`.
- Python client: `make_envelope` now refuses a source id with a trailing newline (such as `"a\n"`), as the server does: the id pattern is matched in full (`fullmatch`) instead of with `$`, which accepted it. The test that marked this as a known failure is now a normal test.
- Python client: the HTTP error response is closed after its body is read, so a server error no longer leaves an unclosed response (`ResourceWarning`).

- READMEs regenerated from the shared source: the description now also mentions the audio chain status.
- The project manifest states its level of evidence (`evidence`: `none`, nothing has been shown to work on a bench or in use) and whether the repository depends on hardware (`hardware_bound`: `false`).

### Added

- Limit tests for both clients (`tests/limits.test.ts`, `tests/test_limits.py`), deterministic and with no network beyond a stand-in on loopback: each server error keeps its status and typed code (a code that is not text, a body that is not JSON and an empty body become `unknown`); the bearer header and the message sent as they are; all twelve channels; node id of 63 and 64 characters and the characters it refuses; timestamp and payload bounds; only the six required keys are built; and the Python client has the same channels, schema version and node id pattern as the TypeScript one. Known gap, not changed here: the Python node id check accepts a trailing newline (`$` instead of `\Z`) that the server pattern refuses; the test that shows it is marked as an expected failure and will fail once the check is fixed, so the mark must be removed then.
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
