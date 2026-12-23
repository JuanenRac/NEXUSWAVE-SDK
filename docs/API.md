# Client interface

Two clients with the same calls: TypeScript (`src/index.ts`) and Python (`python/nexuswave_sdk`). Names are camelCase in one and snake_case in the other. What each route needs is in the documentation of NEXUSWAVE-SERVER.

| TypeScript | Python | What it does |
|---|---|---|
| `info` | `info` | name and version of the server |
| `nodes` | `nodes` | known nodes |
| `chain` | `chain` | status of the audio chain; nodes outside the contract are left out |
| `events` | `events` | node lists as they change |
| `send` | `send` | one message, with the ingest token |
| `login`, `logout`, `me` | `login`, `logout`, `me` | session and own account |
| `changePassword` | `change_password` | own password |
| `setupTwoFactor`, `confirmTwoFactor`, `disableTwoFactor` | `setup_two_factor`, `confirm_two_factor`, `disable_two_factor` | second factor |
| `renewRecoveryCodes` | `renew_recovery_codes` | new recovery codes |
| `users`, `createUser`, `changeUser`, `deleteUser` | `users`, `create_user`, `change_user`, `delete_user` | accounts |
| `auditLog` | `audit` | who did what |
| `backup`, `restore` | `backup`, `restore` | encrypted backup; restoring needs confirmation |
| `alarms`, `acknowledgeAlarm` | `alarms`, `acknowledge_alarm` | alarms of the nodes and saying that one was seen |
| `sendCommand`, `commands` | `send_command`, `commands` | orders to nodes and how they ended; the one that switches RF on needs `confirm` |
| `sendRds` | `send_rds` | the RDS settings of a station to an RDS node; they appear in `commands` as `rds.apply` |
| `serverInfo`, `serverLogs`, `diagnostics`, `restartServer` | `server_info`, `server_logs`, `diagnostics`, `restart_server` | the server itself |
| `redundancy`, `redundancyEvents` | `redundancy`, `redundancy_events` | main and backup chains: selected leg, health and switching events |
| `selectRedundancyLeg`, `releaseRedundancy`, `unlockRedundancy` | `select_redundancy_leg`, `release_redundancy`, `unlock_redundancy` | select a leg by hand, end that and clear the locks; RF is never switched on |
| `automation`, `automationSchedule`, `automationHistory` | `automation`, `automation_schedule`, `automation_history` | audio automation: what is selected now, the schedule and its history |
| `saveAutomationSchedule`, `overrideAutomation`, `releaseAutomation` | `save_automation_schedule`, `override_automation`, `release_automation` | replace the schedule, select a source and a profile by hand and end that; RF is never switched on |
| `updateStatus`, `checkUpdate`, `uploadUpdate` | `update_status`, `check_update`, `upload_update` | look at and stage an update |
| `applyUpdate`, `rollbackUpdate` | `apply_update`, `rollback_update` | install or go back, with confirmation |

A refusal of the server raises `NexuswaveError` with the HTTP `status` and the error `code`, and with `retryAfterS` / `retry_after_s` when the server says how long to wait (`429`: `too_many_attempts`, `rate_limited`). The clients do not try again by themselves.\n\nThe interface is `/api/v1`; how it changes is in the versioning policy of NEXUSWAVE-API. Which roles may call each route is in its contract. `makeEnvelope` and `make_envelope` build a message of the contract; `readChain` and `read_chain` check a chain status.
