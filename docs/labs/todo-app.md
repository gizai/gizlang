---
description: "Build a collaborative Todo application with GizApp: a typed model, a live page and one native process."
---
# Todo application lab

In this lab you build a Todo application that two browser tabs share. A change in one tab shows in the other at once.
You need the toolchain from the [Quickstart](../quickstart.md). The source is
[`examples/apps/todo/`](https://github.com/gizai/gizlang/tree/main/examples/apps/todo/), and `tests/app/todo.test.giz` tests it.

## Make the project

```sh
giz init my-todo-app --template todo
cd my-todo-app
```

The template makes these files:

```text
my-todo-app/
├── model.ts           # The table and its rules
├── pages/
│   └── index.ghtml    # The page
├── app.ts             # The entry point and the HTTP listener
└── package.json       # The app for Node, Bun and Deno
```

## Declare the model

`model.ts` declares one table, as a type and its schema value:

```typescript file="examples/apps/todo/model.ts"
import { schema, key, text, flag } from "@giz/app";

/** A thing to do. The key is made when the row is added and sorts by time. */
export type Todo = { id: string; text: string; done: boolean };
export const Todo = schema<Todo>("todos", { id: key(), text: text({ min: 1, max: 80 }), done: flag() });
```

- `schema<Todo>("todos", ...)` names the table, which the app makes on its first start.
- `key()` makes a unique key when a row is added. The keys sort by time.
- `text({ min: 1, max: 80 })` limits the length of the text. The form and every write check it.

## Bind the page to the table

The script of `pages/index.ghtml` declares the state of the page:

```html
<script>
import {Field, Check, Chip, controlId, describedBy} from "@giz/app";
import {Todo} from "../model.ts";

let filter: string = url("all");
const todos = table(Todo, "id desc");
</script>
```

- `table(Todo, "id desc")` is a live view of the table, newest first. A commit from any tab updates it.
- `url("all")` keeps the filter in the address, so a reload or a shared link keeps it.

The markup reads and writes that state:

```html
<form create={todos} class="todo-composer">
  <Field name="text" label="Add a task" hint="">
    <input id={controlId("text")} name="text" placeholder="What needs your attention?" autocomplete="off" aria-describedby={describedBy("text", false)}/>
  </Field>
  <button class="ui-button pri">Add task</button>
</form>

<ul class="todos" aria-label="Todos">
  <li each={t of todos.where(t => filter === "all" || t.done === (filter === "done"))} key={t.id} class:done={t.done}>
    <Check label={t.text}><input type="checkbox" checked={t.done}/></Check>
    <Chip if={t.done} label="Done" tone="ok"/>
    <button class="ui-button ghost todo-remove" onclick={todos.remove(t)} aria-label={"Remove " + t.text}>Remove</button>
  </li>
</ul>
```

- `<form create={todos}>` adds a record from the fields of the form, after the model's rules pass.
- `each`, with `key`, makes one item for each record. A checkbox `checked={t.done}` writes the field back.
- `onclick={todos.remove(t)}` removes the record.

The [whole page](https://github.com/gizai/gizlang/blob/main/examples/apps/todo/pages/index.ghtml) also has the
header, the filter, the empty state and its own layout. The [GizApp guide](../guides/app.md) explains each form.

## Serve it

`app.ts` starts the application:

```typescript file="examples/apps/todo/app.ts"
// A live todo app over a typed table: the page reads and writes Todo rows, the form checks the table's rules, and every
// open tab shows a change by itself. Run it with `giz live app.ts` (or `node app.ts` / `bun app.ts`), then open
// http://127.0.0.1:8080 (PORT chooses another port). The todos live in SQLite, in data/app.db; DATABASE_URL names
// another database.
import { app } from "@giz/app";
import { Todo } from "./model.ts";

app({ tables: [Todo] }).listen(8080);
```

## Run it in two tabs

```sh
giz live app.ts
```

Open `http://127.0.0.1:8080` in two tabs. The first start makes the table:

![The Todo application with no tasks](../images/guidebook/todo-app-initial.png)

1. In tab A, type `Review the Learning page` and press **Add task**. Tab B shows the new task and the new count.
2. In tab B, select the task's checkbox. Tab A shows it as done.

![Two tabs that show the same tasks](../images/guidebook/todo-app-active.png)

The database file `data/app.db` (SQLite), the WebSocket channel and the page renderer all run in this one native
process. `node app.ts` or `bun app.ts` runs the same files on Node or Bun.

## An agent uses the table tools

`GET /_tools` lists the five tools of the `Todo` table, each with a JSON Schema of its input. An agent marks a task done
with `update_Todo`, and reads or adds tasks with the other four. The agent calls one with `POST /_a/NAME` and a JSON body,
such as `{"id":"...","text":"...","done":true}` for `update_Todo`. The call runs as the person of the request, through the
same rules as the page.

## Next steps

- [GizApp guide](../guides/app.md): routes, forms, search and live data.
- [Models and policies](../guides/model.md): rules, keys and who can read a record.
- [Design screens](../guides/design.md): GizApp's parts and tokens.
- [GizStack workspace lab](https://gizstack.com/docs/platform/gizdesk-tour): a larger application on the same parts.
