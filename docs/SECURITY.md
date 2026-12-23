# Security

* Tokens and the session are kept in memory only. Do not write them to a repository or a log.
* Over `http://` passwords and tokens travel in clear. Use `https://` over a network; a self-signed certificate has to be trusted by the system.
* The account, backup and update calls of the TypeScript client follow no redirect.
* A browser cannot add a header to a WebSocket, so `events` with a token needs Node.js in the TypeScript client.
* The clients check the shape of the chain status, not who sent it.
