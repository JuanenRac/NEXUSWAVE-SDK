# Client interface

Two clients with the same calls: TypeScript (`src/index.ts`) and Python (`python/nexuswave_sdk`). Names are camelCase in one and snake_case in the other. What each route needs is in the documentation of NEXUSWAVE-SERVER.

| TypeScript | Python | What it does |
|---|---|---|
| `health` | `health` | whether the server is up; no token is sent |
| `info` | `info` | name and version of the server |
| `nodes` | `nodes` | known nodes |
| `chain` | `chain` | status of the audio chain; nodes outside the contract are left out; with `meters` it also asks for the level meters and the simulated mark of each node |
| `events` | `events` | node lists as they change |
| `send` | `send` | one message, with the ingest token |
| `login`, `logout`, `me` | `login`, `logout`, `me` | session and own account |
| `changePassword` | `change_password` | own password |
| `setupTwoFactor`, `confirmTwoFactor`, `disableTwoFactor` | `setup_two_factor`, `confirm_two_factor`, `disable_two_factor` | second factor |
| `renewRecoveryCodes` | `renew_recovery_codes` | new recovery codes |
| `users`, `createUser`, `changeUser`, `deleteUser` | `users`, `create_user`, `change_user`, `delete_user` | accounts |
| `auditLog` | `audit` | who did what |
| `backup`, `restore` | `backup`, `restore` | encrypted backup; restoring needs confirmation |
| `history`, `nodeHistory` | `history`, `node_history` | the readings the server keeps of each node, over time |
| `historySettings`, `saveHistorySettings` | `history_settings`, `save_history_settings` | how long the readings are kept, within what the disk and the memory allow |
| `emission` | `emission` | which source and profile were selected on air, period by period |
| `powerSchedule`, `savePowerSchedule` | `power_schedule`, `save_power_schedule` | power timetable of a transmitter; off until `enabled`, it goes to the node only with `send`, `mute` holds it at 0 W and RF is never switched on |
| `setPower` | `set_power` | one power setpoint by hand to the node of a transmitter; the node's own maximum wins |
| `emissionSettings`, `saveEmissionSettings` | `emission_settings`, `save_emission_settings` | whether the silences the nodes report are recorded; they come in `emission` as `silences` |
| `rdsLive`, `saveRdsLive`, `previewRdsLive` | `rds_live`, `save_rds_live`, `preview_rds_live` | live texts of the RDS of a node: names and RadioTexts in turn, sources and timetable; off until `enabled` |
| `testRdsSource`, `pushRdsSourceValue` | `test_rds_source`, `push_rds_source_value` | try a source of live texts, and bring a text to a webhook source |
| `alarms`, `acknowledgeAlarm` | `alarms`, `acknowledge_alarm` | alarms of the nodes, in a language when one is asked for, and saying that one was seen |
| `alarmSettings`, `saveAlarmSettings` | `alarm_settings`, `save_alarm_settings` | the language of the alarm messages for clients that ask for none |
| `network`, `saveNetworkSettings` | `network`, `save_network_settings` | readings of the audio that arrives over the network (`sync_error_us`, the two paths) and the switch of the path alarm |
| `noticeChannels`, `saveNoticeChannels`, `testNotice` | `notice_channels`, `save_notice_channels`, `test_notice` | the e-mail and Telegram channels, off from the factory |
| `sendReport` | `send_report` | send a report by the channels that are on, with the ingest token |
| `sendCommand`, `commands` | `send_command`, `commands` | orders to nodes and how they ended; the one that switches RF on needs `confirm` |
| `sendRds` | `send_rds` | the RDS settings of a station to an RDS node; they appear in `commands` as `rds.apply` |
| `rdsAlerts`, `saveRdsAlerts` | `rds_alerts`, `save_rds_alerts` | the switches of traffic messages (TMC) and emergency warnings (EWS), off from the factory, and the warnings that are on |
| `endRdsWarning` | `end_rds_warning` | end the alarm or test of a node; an alarm is started with `sendRds` and `confirm` |
| `pairingSettings`, `savePairingSettings` | `pairing_settings`, `save_pairing_settings` | the switches of pairing by QR and of discovery, off from the factory |
| `pairingCode`, `pairingFacts` | `pairing_code`, `pairing_facts` | a one use code for a QR and what it opens |
| `serverInfo`, `serverLogs`, `diagnostics`, `restartServer` | `server_info`, `server_logs`, `diagnostics`, `restart_server` | the server itself |
| `redundancy`, `redundancyEvents` | `redundancy`, `redundancy_events` | main and backup chains: selected leg, health and switching events |
| `selectRedundancyLeg`, `releaseRedundancy`, `unlockRedundancy` | `select_redundancy_leg`, `release_redundancy`, `unlock_redundancy` | select a leg by hand, end that and clear the locks; RF is never switched on |
| `automation`, `automationSchedule`, `automationHistory` | `automation`, `automation_schedule`, `automation_history` | audio automation: what is selected now, the schedule and its history |
| `saveAutomationSchedule`, `overrideAutomation`, `releaseAutomation` | `save_automation_schedule`, `override_automation`, `release_automation` | replace the schedule, select a source and a profile by hand and end that; RF is never switched on |
| `updateStatus`, `checkUpdate`, `uploadUpdate` | `update_status`, `check_update`, `upload_update` | look at and stage an update |
| `applyUpdate`, `rollbackUpdate` | `apply_update`, `rollback_update` | install or go back, with confirmation |

## The side of a node

`NexuswaveNode` builds the messages of one node and reads its orders. It opens no connection, switches nothing on and carries out no order: the node brings its own MQTT client, or sends the messages over HTTP with `send`.

| TypeScript | Python | What it does |
|---|---|---|
| `new NexuswaveNode(id)` | `NexuswaveNode(id)` | the node |
| `heartbeat`, `health`, `capabilities` | the same | that it is there, how it is and what it can do |
| `alarm` | `alarm` | raise or clear an alarm |
| `transmitterStatus` | `transmitter_status` | the report of the node of a transmitter |
| `message` | `message` | any other message of the contract |
| `chainStatus` | `chain_status` | the status of its audio chain, published retained on `chainTopic` / `chain_topic` |
| `readCommand` | `read_command` | an order for this node; null when it is for another, expired, malformed or already read |
| `result` | `result` | `ack` or `nack` on receipt, then `done` or `failed` |
| `topic`, `commandTopic`, `chainTopic` | `topic`, `command_topic`, `chain_topic` | the MQTT topics |
| `parseCommand` | `parse_command` | as `readCommand`, without remembering what was read |

The order `transmitter.power.set` carries `power_w` in watts. The node applies its own maximum (`done` with `limited_to_node_maximum`) or answers `nack` with one of `POWER_REFUSALS`.

`transmitter.start` switches RF on: the order says so (`switchesRfOn` / `switches_rf_on`). An order whose name is not known comes with `known` false, to be answered with `nack`. Subscribe and publish with QoS 1.

A refusal of the server raises `NexuswaveError` with the HTTP `status` and the error `code`, and with `retryAfterS` / `retry_after_s` when the server says how long to wait (`429`: `too_many_attempts`, `rate_limited`). The clients do not try again by themselves.

The interface is `/api/v1`; how it changes is in the versioning policy of NEXUSWAVE-API. Which roles may call each route is in its contract. `makeEnvelope` and `make_envelope` build a message of the contract; `readChain` and `read_chain` check a chain status.
