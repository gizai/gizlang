---
name: giz
description: Use Giz text, image, video, audio, speech, embedding, reranking, Drive, and Computer capabilities from an AI agent. Trigger when the user asks to run an AI model through Giz, generate or transform media, embed or rerank content, inspect or modify Giz Drive files, operate a Giz Computer or terminal, or discover live Giz models and their parameters.
---

# Giz

Use the `giz` CLI or the configured Giz MCP server. Prefer MCP when available and the CLI when working in a shell.

## Workflow

1. Run `model_list` before selecting an unfamiliar media model.
2. Run `model_get` and treat its live input schema as the source of truth.
3. Call `model_run` with the exact model ID and supported inputs.
4. Generation returns a durable job. Poll `job_get`; do not resubmit while it is queued or processing.
5. Preserve completed Drive URLs and paths. Use Drive tools to inspect or organize results.
6. Use `giz_computer_exec` for commands; it runs outside persistent terminals and has a bounded deadline. Use `terminal_list`, `terminal_observe`, and `terminal_send` only to inspect or interact with an existing visible session. Pass a known exact Computer name, slug, or ID directly as `computer`; use `computer_list` only when the target is unknown or ambiguous.
7. Ask for explicit confirmation immediately before destructive Drive removal, Computer runtime changes, or commands with material side effects.

## CLI

Connect once in a browser:

```bash
giz auth login
```

Discover and generate:

```bash
giz model list --type image-generation
giz model get MODEL_ID
giz model run MODEL_ID --input '{"prompt":"..."}'
```

Use the OpenAI-compatible chat boundary:

```bash
giz chat gpt-6-luna "..."
```

Upload local media into an exact model field:

```bash
giz model run MODEL_ID \
  --input '{"prompt":"Animate this frame"}' \
  --upload image=./frame.png
```

Invoke an exact item-driven tool:

```bash
giz invoke drive.readFile --input '{"path":"notes/brief.md"}'
```

Pass `--json` for machine output. Use `GIZ_TOKEN` only in ephemeral automation.

## Boundaries

- Do not guess model ids, parameter names, enum values, or costs.
- Do not turn argv arrays into shell strings.
- Do not read binary Drive content unless the task needs it; prefer returned URLs and metadata.
- Do not retry failed generations blindly. Report the provider or contract error.

Read [references/operations.md](references/operations.md) when MCP discovery is unavailable or when choosing between Drive and Computer tools.

App changes pass the `revision` read from `giz app list` explicitly.
`run`, `publish` and `delete` require `--expected-revision REVISION`.
The `--input` of `create` and `save` carries `id` and `expectedRevision` (0 for a new App).
The CLI never re-reads the list to substitute a revision, so the server rejects the call if another change landed after your review.

The table below is generated from the CLI dispatcher and the tool descriptors of the giz.ai server, which checks it.

<!-- cli-surface:start -->
| Command | Tool ID | MCP tool | Required input | Scope | Agent discovery |
| --- | --- | --- | --- | --- | --- |
| model list | model.list | model_list | - | giz.read | model.list |
| model get | model.get | model_get | model | giz.read | model.get |
| model run | model.run | model_run | model, input | giz.inference | model.run |
| generate image | generateImage | generateImage | prompt | giz.write | generateImage |
| generate video | generateVideo | generateVideo | prompt | giz.write | generateVideo |
| generate music | generateMusic | generateMusic | prompt | giz.write | generateMusic |
| generate talking-head | generateTalkingHead | generateTalkingHead | prompt, references | giz.write | generateTalkingHead |
| generate audio | generateAudio | generateAudio | purpose | giz.write | generateAudio |
| job list | job.list | job_list | - | giz.read | server job |
| job get | job.get | job_get | job | giz.read | server job |
| job wait | job.get | job_get | job | giz.read | server job |
| job cancel | job.cancel | job_cancel | job | giz.destructive | server job |
| credits | account.credits | account_credits | - | giz.read | account.credits |
| drive ls | drive.list | drive_list | - | giz.read | drive.list |
| drive list | drive.list | drive_list | - | giz.read | drive.list |
| drive search | drive.search | drive_search | query | giz.read | drive.search |
| drive read | drive.readFile | drive_readFile | path | giz.read | drive.readFile |
| drive write | drive.writeFile | drive_writeFile | path, content | giz.write | drive.writeFile |
| drive mkdir | drive.makeDirectory | drive_makeDirectory | path | giz.write | drive.makeDirectory |
| drive move | drive.movePath | drive_movePath | from, to | giz.write | drive.movePath |
| drive delete | drive.deletePath | drive_deletePath | path | giz.destructive | drive.deletePath |
| table list | workspace.objects | workspace_objects | - | giz.read | workspace.objects |
| table get | workspace.objects | workspace_objects | - | giz.read | workspace.objects |
| table read | table.readRows | table_readRows | table | giz.read | table.readRows |
| table write | table.writeRows | table_writeRows | table | giz.write | table.writeRows |
| table action | workspace.executeAction | workspace_executeAction | view, action | giz.execute | workspace.executeAction |
| computer list | computer.list | computer_list | - | giz.read | computer.list |
| computer get | computer.get | computer_get | - | giz.read | external only |
| computer start | computer.start | computer_start | - | giz.execute | external only |
| computer stop | computer.stop | computer_stop | - | giz.destructive | external only |
| computer exec | computer.exec | giz_computer_exec | - | giz.execute | computer.exec |
| app list | app.list | app_list | - | giz.read | app.list |
| app create | app.save | app_save | id, expectedRevision | giz.execute | app.save |
| app save | app.save | app_save | id, expectedRevision | giz.execute | app.save |
| app run | app.run | app_run | id, expectedRevision | giz.execute | app.run |
| app publish | app.publish | app_publish | id, expectedRevision, visibility | giz.write | app.publish |
| app open | app.open | app_open | id | giz.read | app.open |
| app delete | app.delete | app_delete | id, expectedRevision | giz.destructive | app.delete |
| plugin list | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin search | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin inspect | plugin.catalog | plugin_catalog | - | giz.read | plugin.catalog |
| plugin install | plugin.install | plugin_install | - | giz.execute | plugin.install |
| plugin update | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin enable | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin disable | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin remove | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin publish | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| plugin unpublish | plugin.manage | plugin_manage | operation | giz.destructive | plugin.manage |
| connection list | capability.status | capability_status | - | giz.read | capability.status |
| agent start | agent.start | agent_start | agentId, prompt | giz.execute | external only |
| agent status | agent.status | agent_status | turnId | giz.read | agent.status |
| agent cancel | agent.cancel | agent_cancel | turnId | giz.execute | agent.cancel |
<!-- cli-surface:end -->
