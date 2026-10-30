---
description: "Build a collaborative Todo application with GizWeb: a typed model, a live page and one native process."
---
# Todo application lab

In this lab you build a Todo application that two browser tabs share. A change in one tab shows in the other at once.
You need the toolchain from the [Quickstart](../quickstart.md). The source is
[`examples/todo/`](https://github.com/gizai/gizlang/tree/main/examples/todo/), and `tests/web/todo.test.giz` tests it.

## Make the project

```sh
giz init my-todo-app --template todo
cd my-todo-app
```

The template makes three files:

```text
my-todo-app/
├── model.giz          # The data model and its rules
├── pages/
│   └── index.ghtml    # The page
└── main.giz           # The entry point and the HTTP listener
```

## Declare the model

`model.giz` declares one table:

```typescript gizlang file="examples/todo/model.giz"
import * as Model from "gizdb:model";

/** A thing to do. The key is made when the record is added and sorts by time. */
@Model.Table("todos")
export type Todo = {
    @Model.Key
    id: string;
    @Model.Min(1) @Model.Max(80)
    text: string;
    done: boolean;
};
```

- `@Model.Table("todos")` declares the table in the GizDB database of the process.
- `@Model.Key` makes a unique key when a record is added. The keys sort by time.
- `@Model.Min(1) @Model.Max(80)` limits the length of the text. The form and every write check it.

## Bind the page to the table

The script of `pages/index.ghtml` declares the state of the page:

```html
<script>
import {Field, Check, Chip, controlId, describedBy} from "gizweb";
import {Todo} from "../model.giz";

let filter = "all" @url;
const todos = table<Todo>("id desc");
</script>
```

- `table<Todo>("id desc")` is a live view of the table, newest first. A commit from any tab updates it.
- `let filter = "all" @url` keeps the filter in the address, so a reload or a shared link keeps it.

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

The [whole page](https://github.com/gizai/gizlang/blob/main/examples/todo/pages/index.ghtml) also has the
header, the filter, the empty state and its own layout. The [GizWeb guide](../guides/web.md) explains each form.

## Serve it

`main.giz` starts the application:

```typescript gizlang file="examples/todo/main.giz"
// A live todo app over a typed table: the page reads and writes Todo records, the form checks the model's rules, and
// every open tab shows a change by itself. Run: giz run main.giz, then open http://127.0.0.1:8080. With
// TLS_DOMAINS=todo.example.com set, it gets its certificate and serves HTTPS with HTTP/2 and HTTP/3.
// The todos live in the GizDB database that this process serves, in the folder data/db: there is no server to start.
// DATABASE_URL may name a gizdb or PostgreSQL server instead.
import {System} from "gizlang:system";
import * as Model from "gizdb:model";
import * as Pages from "gizweb:pages";
import {Todo} from "./model.giz";
import {site} from "./pages/.routes";

function main(sys: System): i64 {
    return Pages.app(sys, site, [Model.shape<Todo>()]).listen(8080);
}
```

## Run it in two tabs

```sh
giz run main.giz
```

Open `http://127.0.0.1:8080` in two tabs. The first start makes the table:

![The Todo application with no tasks](../images/guidebook/todo-app-initial.png)

1. In tab A, type `Review the Learning page` and press **Add task**. Tab B shows the new task and the new count.
2. In tab B, select the task's checkbox. Tab A shows it as done.

![Two tabs that show the same tasks](../images/guidebook/todo-app-active.png)

The database, the WebSocket channel and the page renderer all run in this one native process.

## An agent uses the table tools

`GET /_tools` lists the five tools of the `Todo` table, each with a JSON Schema of its input. An agent marks a task done
with `update_Todo`, and reads or adds tasks with the other four. The agent calls one with `POST /_a/NAME` and a JSON body,
such as `{"id":"...","text":"...","done":true}` for `update_Todo`. The call runs as the person of the request, through the
same rules as the page.

## Next steps

- [GizWeb guide](../guides/web.md): routes, forms, search and live data.
- [Models and policies](../guides/model.md): rules, keys and who can read a record.
- [Design screens](../guides/design.md): GizWeb's parts and tokens.
- [GizDesk lab](gizdesk.md): a larger application on the same parts.
