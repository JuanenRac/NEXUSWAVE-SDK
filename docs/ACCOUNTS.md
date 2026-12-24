# Accounts, backups and updates

| Python | TypeScript | Who may |
|---|---|---|
| `login`, `logout`, `me` | `login`, `logout`, `me` | anyone with an account |
| `change_password` | `changePassword` | the signed in account |
| `setup_two_factor`, `confirm_two_factor`, `disable_two_factor` | `setupTwoFactor`, `confirmTwoFactor`, `disableTwoFactor` | the signed in account |
| `users`, `create_user`, `change_user`, `delete_user` | `users`, `createUser`, `changeUser`, `deleteUser` | administrator |
| `audit`, `update_status`, `check_update` | `auditLog`, `updateStatus`, `checkUpdate` | administrator or technician |
| `server_info`, `server_logs`, `diagnostics` | `serverInfo`, `serverLogs`, `diagnostics` | administrator or technician |
| `restart_server` | `restartServer` | administrator |
| `send_command` with `identify`, `transmitter.start` or `transmitter.stop` | `sendCommand` | administrator, technician or operator |
| `send_command` with `restart` | `sendCommand` | administrator or technician |
| `set_power`, `save_power_schedule`, `save_emission_settings` | `setPower`, `savePowerSchedule`, `saveEmissionSettings` | administrator or technician |
| `backup`, `restore` | `backup`, `restore` | administrator |
| `upload_update`, `apply_update`, `rollback_update` | `uploadUpdate`, `applyUpdate`, `rollbackUpdate` | administrator |

"Administrator" is a signed in account with that role, or the `NEXUSWAVE_ADMIN_TOKEN` of the server: `admin_token` in Python, the sixth argument of the TypeScript constructor. A session also serves to read when the server asks for a login.

A refusal is a `NexuswaveError` with the status and the code of the server (`code_required`, `forbidden`, `not_confirmed`, `update_off` and so on). `restore` needs `confirm`; applying and going back need the name of the component again. Without HTTPS, passwords and tokens travel in clear.

## Tests against the server

`tests/test_server.py` and `tests/server.test.ts` start a built NEXUSWAVE-SERVER named by `NEXUSWAVE_SERVER_DIR` and are skipped without it. CI builds the current `main` of the server, and fails when a route of its contract has no client call.
