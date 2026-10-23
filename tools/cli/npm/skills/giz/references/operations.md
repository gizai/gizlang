# Giz operation map

| Goal | Operation |
|---|---|
| Discover non-LLM models and fields | `model_list`, `model_get` |
| Run any live non-LLM model | `model_run` |
| Track durable generation | `job_list`, `job_get`, `job_cancel` |
| List, search, or read Drive | `drive_list`, `drive_search`, `drive_readFile` |
| Create or change Drive content | `drive_writeFile`, `drive_makeDirectory`, `drive_movePath`, `drive_importUrl` |
| Move Drive content to Trash | `drive_deletePath` |
| Read a table's fields and rows | `table_readRows` |
| Create, update or remove table rows (one undoable change per call) | `table_writeRows` |
| Turn rows into a new table | `table_createFromRows` |
| Discover and control Computers | `computer_list`, `computer_start`, `computer_stop` |
| Run a Computer command | `giz_computer_exec` |
| Find, inspect, or interact with an existing terminal | `terminal_list`, `terminal_observe`, `terminal_send` |
| Record, inspect or transform media | `media_capture`, `media_probe`, `media_process` |

Always prefer the live `tools/list` result over this map. Streamable HTTP MCP is `/api/mcp`; ChatGPT OpenAPI is `/api/openapi.json`; the authenticated HTTP manifest is `/api/tools`. `giz_computer_exec` accepts an exact Computer name, slug, or ID as `computer`, argv `command`, optional `stdin`, `cwd`, and `deadlineMs`; do not send `timeoutMs`, `yieldMs`, `sessionId`, or shell command strings. Omit `computer` for the default Computer and use `computer_list` only when the target is unknown or ambiguous.
