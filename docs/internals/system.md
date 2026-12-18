---
description: "How a program reaches outside itself: the System value, files, processes, sockets, JavaScript and Python, and effects."
---
# System interface

This document describes the parts of Gizlang that a program uses to reach outside itself:
tasks, files, the network, processes, native libraries and live state. The language itself is
in [LANGUAGE](../reference/language.md).

## Contents

1. [Tasks](#tasks)
2. [System](#system)
3. [Files and directories](#files-and-directories)
4. [Streams, listeners and sockets](#streams-listeners-and-sockets)
5. [TLS](#tls)
6. [Many connections](#many-connections)
7. [Processes and standard streams](#processes-and-standard-streams)
8. [Native functions](#native-functions)
9. [Rings](#rings)
10. [Live state](#live-state)

## Tasks

```typescript gizlang
import {System, Dir} from "gizlang/system";
import * as Task from "gizlang/task";

function fib(n: i64): i64 { if (n < 2) { return n; } return fib(n - 1) + fib(n - 2); }
function countLines(dir: Dir, path: string): i64 { return string(dir.readFile(path)!).split("\n").length; }

function main(): void {
    const a = Task.spawn(() => { return fib(20); });
    const b = Task.spawn(() => { Task.sleep(5); return "done"; });
    const total = Task.join(a)!;   // i64
    const lines = Task.channel<string>(16);
    Task.spawn(() => { Task.send(lines, "hello"); Task.close(lines); return 0; });
    const first = Task.receive(lines);   // Option<string>
    const rows = Task.parallel(4, (band: i64): Vec<f64> => { return [f64(band)]; });
    const counted = Task.thread((): i64 => { return countLines(sys.files()!, "big.log"); });
    const many = counted.join()!;   // i64
    console.log(`${total} ${first ?? ""} ${rows.length} ${Task.join(b)!} ${many}`);
}
```

### Tasks on one thread

`gizlang/task` runs closures as tasks on the thread of the program.

| Function | Meaning |
| --- | --- |
| `spawn(() => {...})` | Starts a task. Returns `Task<T>`. |
| `zip(a, b)` | Starts two tasks, joins both, and returns a typed `Pair` or a `Fault`. |
| `join(t)` | Waits for the task. Gives `T`, or throws `Fault`. The value can be taken one time. |
| `sleep(ms)` | Suspends the calling task. |
| `pause()` | Lets the other ready tasks run. |
| `now()` | Reads a monotonic clock. |
| `cancel(t)` | Gives fault 12 at the next suspension point of the task. The task unwinds through its ordinary exits. |
| `retry(work, n)` | Runs `work` in new tasks until one succeeds. |
| `within(ms, work)` | Cancels `work` at a deadline (fault 12). |

- `sleep`, `join` and I/O suspend only the calling task.
- A task never lives longer than the task that spawned it. When the work of a task returns,
  its children that are not joined are cancelled, and the task waits for them. The same is
  true for the process `main`.
- A fault ends only its own task. The parent sees it as a `Fault` that `join` throws.
- Spawn has the effects `{io, fail}`. The effects of the closure belong to the task that spawns it.
- Tasks take turns: one runs until it suspends ([RUNTIME: Tasks](runtime.md#tasks)). Choose by the work:
  waiting on I/O or on other tasks is a `spawn`; computing on many cores with no I/O is `Task.parallel`; long or
  blocking work with its own I/O (a native library call, a long computation beside a server) is `Task.thread`, its own
  thread and World. A long loop on a task's thread calls `pause()` now and then, or every other task waits.

### Channels

`channel<T>(capacity)` makes a bounded first-in, first-out queue between tasks.

- `send(c, v)` moves `v` in. It waits while the channel is full. It returns false after the
  channel is closed.
- `receive(c)` waits for the oldest value and gives `Option<T>`. It gives `none` when the
  channel is closed and empty.
- `close(c)` ends sending.
- A channel belongs to the task that made it. When that task ends, the channel closes and
  releases the values that it still holds.
- A receive that nothing can satisfy is fault 13.
- `trySend(c, v)` never waits. It drops `v` when the channel is full or closed.
- `respond(c, v)` also drops a late response when the task of the recipient has ended, and
  returns false. It cannot send into a slot that is used again. Ordinary sends to stale
  handles still give fault 14.
- `deliver(c, v)` waits for room as `send` does, to a recipient that may leave: it returns false
  when the channel is closed or its task has ended, before or while it waits, and never faults.
  A worker streams the pieces of an answer to its caller this way.
- `reply<T, E>()` is one answer from another task, which may fail. The worker calls `r.answer(() => work())` or
  `r.fail(e)`, as `respond` does. The caller's `r.wait(ms)` gives the value, throws the failure, or gives none after
  `ms`. `using r = reply<T, E>()` disposes it, so a late answer is dropped. `crossingReply` takes the answer of a
  task of another thread.
- Two types carry a value or a failure between tasks, each with one job. A `Promise<T, E>` is the outcome of a
  task's own body (`async`, `await`). A `Reply<T, E>` is the outcome that one task settles for another (a worker for
  its caller). `await` makes a fault of the Promise's task this task's fault; `promise.value(onFault)` throws it as the
  error that `onFault` gives, so a caller that asks many workers goes on. `promise.cancel()` cancels its task.
- A value costs approximately 13 ns through a plain channel between tasks.

### Crossing channels and cells

`crossing<T>(capacity)` is a channel between threads.

- The tasks of any thread (`thread`) can send, receive and close it while the task that made
  it lives.
- Each value is received one time, however many threads receive.
- A sent value is marked shared. The sender can keep a copy and change it (a write copies).
- Values cannot hold `Ref` values. The compiler refuses them.
- A wait on a crossing channel is never fault 13, because a different thread can still send.
- A plain channel belongs to its thread. A use from a different thread is fault 14.
- A value costs approximately 170 to 200 ns through a crossing channel between threads.

`cell<T>(initial)` is one value that every thread reads. It has the role of `ArcSwap` in Rust.

- `c.load()` gives the latest stored value. `c.store(v)` replaces it.
- `c.dispose()` drops the value at once, not when the task that made the cell ends. A load or store after it is a
  fault. A long task that makes cells for data it later retires closes them to give the memory back.
- Neither operation waits. A reader keeps what it loaded.
- Its values are marked shared and cannot hold `Ref` values, as on a crossing channel. A cell
  is a crossing channel with one slot: a store replaces it, and a load copies it.
- A load costs approximately 11 ns.

`Atomic` is one `i64` that every task of every thread changes. The Gizlang runtime uses LLVM atomics with C11's orders. They do not
wait and do not allocate. Each one takes an optional memory order, sequentially consistent (`"seqCst"`) by default:
a load `"relaxed"`, `"acquire"` or `"seqCst"`, a store `"relaxed"`, `"release"` or `"seqCst"`, and `fetchAdd` and
`compareExchange` any of these or `"acqRel"` (`counter.fetchAdd(1, "relaxed")`). The types `LoadOrder`, `StoreOrder`
and `Order` admit only the orders valid for each operation.

- `atomic(initial)` makes a new atomic. It uses 8 bytes until the process ends.
- `a.load()` gives the value. `a.store(v)` replaces it and gives `true`.
- `a.fetchAdd(delta)` adds `delta` and gives the value from before the addition. An overflow wraps.
- `a.compareExchange(expected, desired)` sets `desired` only if the value is `expected`.
  It gives `true` if it did.
- `atomicGlobal(name)` gives the one atomic of `name` in the process. The first call makes it
  with the value 0, and every thread gets the same atomic. The call takes a lock, so keep the
  result and do not call it in a hot loop.
- A copy of an `Atomic` refers to the same cell.

### `Ref` values in tasks

Closures, results, channels and function values can hold `Ref` values. The heap keeps them
live while a task, a channel or a function value owns them. A function value is a root while
it lives. Thus a function value stored in the object that its own closure refers to keeps
that object until the value is replaced.

### Parallel work

`parallel(n, body)` runs `body(i)` for each `i` below `n` on the threads of the process (a
pool of one thread for each CPU that it can use). It gives the results in index order as a Vec.

- The body can only compute and fail (effects `{fail}`: no I/O, console, `Ref` values or
  shared state). Thus no order of its calls is observable.
- What the body captures is read-only while it runs, and stays shared after. Its counts
  change atomically. A later write copies it, unless the writer holds its only reference.
  Then it belongs to the writer again and is written in place.
- A fault in any call is the fault of `parallel`. The remaining indexes do not start.
- A `parallel` inside a body shares the pool as any other: a sort inside a parallel group uses every CPU. Sections
  that run at the same time share the threads evenly, and the pool grows to what they want together, up to one thread
  for each CPU. Past 64 sections at once, a new one runs on the thread of its caller.
- A `parallel` also runs on the thread of its caller when the last calls of its body took less
  time in total than to wake the threads (20 µs). A section that becomes longer shares the remainder.

The number of threads is the number of CPUs that the process can use: its affinity, or fewer
when the CPU quota of a container (cgroup v2 `cpu.max`) allows less. `GIZLANG_THREADS=N` sets a
maximum of N threads, and also limits `Task.cores()` to N.

A thread that has finished its part of a section waits 100 µs for the next section before it
sleeps. It does this only when that section started within 100 µs of the end of the previous
section (only the last gap counts). If not, it sleeps immediately.

`fill(total, chunk, body)` makes one Vec in the same way.

- `body(start)` gives the `chunk` items from `start`. The last chunk is the remainder. A
  different length is fault R001.
- Each thread copies its chunk into place, so no serial copy joins the parts.
- `gizai/tensor/*` fuses and multiplies through it: `relu(a*b+c)` over 4M floats went from
  3.1 ms to 0.45 ms.
- Its items own nothing: numbers, bools and records of them.

Memory budget:

- The threads take slices of the memory budget of the caller as they allocate. Thus one busy
  body can use what the others do not use.
- A value shared between threads (captured, sent on a crossing channel, or stored in a cell)
  leaves the budget of its World. It counts against one total of shared bytes, with a maximum
  of the memory limit.
- The thread that frees it last returns it there. Thus a writer keeps its budget when a
  reader frees its old snapshots.

### Threads

`thread(() => {...})` runs work on its own OS thread, in its own World: its own
event loop, tasks, handles and memory budget. `sys` is its own root `System`, as a process
`main` gets.

- It gives `Thread<T>`. `t.join()` waits, gives `T`, or throws `Fault`, and suspends only the
  calling task.
- What the closure captures is marked shared, as for `parallel`. The thread can allocate and
  use `Ref` values inside its own World.
- A closure or result that holds references of the spawner is refused. Captured erased
  functions that can access hidden mutable reference state are also refused.
- A handle of the spawner captured into the thread is fault 14 there.
- A thread that still runs when the task that started it ends is cancelled, as a child task
  that is not joined is (fault 12 at its next suspension point, for example a `Ready.wait`).
  The task then waits for it.
- A join is cancelled with the task that joins.
- A thread that waits on nothing else is still fault 13.
- A `thread` runs on a waiting thread of the `parallel` pool, or on a new one that joins the pool when the work
  returns. Thus a round trip costs approximately 55 µs.
  Most of this time is a new World.

## System

The authority of a program over the outside world comes as one value: `main()`
from `gizlang/system`. All other authority comes from it, and the program passes it on
explicitly. These types have private fields. Thus library code cannot forge them, and cannot
reach anything that it was not given. A helper takes the narrowest value it needs, such as a
`Dir` for files, not the whole `System`.

| Operation | Meaning |
| --- | --- |
| `sys.files()` | The working directory, as a `Dir`. |
| `sys.directory(path)` | Any other directory, by an absolute or relative path (for example, a path from the command line). |
| `sys.connect(host, port)`, `sys.listen(host, port)` | TCP. Names resolve through DNS. On Linux a connection whose handshake took 2 ms or more is on a long path: it gets BBR and `TCP_NOTSENT_LOWAT` 128 KiB; a near peer keeps the system's settings. |
| `sys.bind(host, port)` | UDP. |
| `sys.listenUnix(path)`, `sys.connectUnix(path)` | Unix-domain sockets. Refer to [Streams](#streams-listeners-and-sockets). |
| `sys.arguments()`, `sys.environment(name)` | The command line and the environment. |
| `sys.time()` | Wall-clock milliseconds since 1970. |
| `sys.entropy()` | An unpredictable 64-bit seed. |
| `sys.randomBytes(n)` | `bytes`, or throws `IoError`: `n` secure bytes from the OS (`getentropy`; `BCryptGenRandom` on Windows), for keys and nonces. Zero gives empty bytes. A negative length gives `IoError`. An OS failure gives no partial result. |
| `sys.usage()` | Process measurements. Refer to [Usage](#usage). |
| `sys.stdin()`, `sys.stdout()`, `sys.stderr()` | Standard streams. Refer to [Processes](#processes-and-standard-streams). |
| `sys.printError(line)` | Writes `line` and a newline on standard error, for diagnostics. |
| `sys.exit(code)` | Ends the process. Refer to [Temporary directories and exit](#temporary-directories-and-exit). |

```typescript gizlang
import {Dir, IoError} from "gizlang/system";
function count(dir: Dir): i64 throws IoError {
    const text = dir.readFile("notes.txt");
    return text.length;
}
```

### Usage

`sys.usage(): Usage throws IoError` observes Linux process RSS, peak RSS, user and system
CPU microseconds, and physical disk bytes, from `getrusage` and `/proc`.

- The optional cgroup v2 observation includes current memory, CPU microseconds and disk bytes
  for the full cgroup. The cgroup can contain other processes.
- When the process is not in a cgroup v2, the result is `Option.none`.
- Memory and disk counters are `Option.none` separately when their controller is disabled at
  the actual cgroup of the process. The SDK does not use counters from an ancestor in their place.
- Other counters that are not available or not valid fail. They do not become false zero values.
- These are observations. They are not resource reservations or attribution to each request.

### Memory limit

`gizlang/memory.limitBytes()` gives the configured World and shared memory limit of the allocator. It is not free RAM,
and it is not the remaining allocation credit. The DB resource policy gets the limit from this owner. It does not parse
the environment and defaults again.

## Files and directories

### Paths and process directories

- `sys.currentDirectory()` returns the physical working directory of the process,
  independently of `PWD`.
- `sys.absolute(path)` returns an absolute path unchanged. It reads a relative path against
  `currentDirectory()`. The path does not have to exist.
- `sys.realPath(path)` resolves an existing path in the namespace of the process.
- They return `string`, or throw `IoError`. They refuse invalid UTF-8 and paths that are too long.
- The OS resolver returns its path and error together. It keeps missing paths, components
  that are not directories, and symbolic link loops as different errors.
- `sys.makeDirectories(path)` creates parent directories. It does not collapse symbolic links
  and `..` lexically.
- Atomic file replacement, copying and immutable tree publication accept `durable = false` for rebuildable caches.
  This preserves staging, exclusive creation, cleanup and rename while omitting file and directory syncs. The default
  remains durable. `sys.makeDirectories(path, false)` likewise omits directory syncs.
- `sys.removeTree(path)` and `dir.removeTree(relativePath)` remove children through the
  directory capability. They never follow child links. A missing tree is already removed.
  File system roots and dot roots are refused.

### Copy, move and links

- `dir.cloneFile(from, target, to, immutable)` creates an exclusive, durable file clone.
  It returns `FileClone.reflink()` or `FileClone.hardLink()`. It never copies file bytes.
  Mutable files require Linux `FICLONE` support. Other file systems return an error.
  Set `immutable` to true only when both namespaces keep the inode immutable for its entire
  lifetime. This permits `linkat` when reflink is unavailable. Replacement and unlink are safe;
  writes, truncation and inode metadata changes violate this contract.
  Hard-link fallback also requires WRITE on the source directory grant. A read grant alone
  cannot give a destination authority to change the source inode.

- `stream.copyTo(to)` copies the rest of a stream. File to file, the kernel copies (or clones)
  the bytes with `copy_file_range` on the I/O pool; elsewhere it falls back to bounded buffers.
- `sys.copyFile(from, to)` copies with `copyTo` and publishes through `replaceWith`. It
  copies ordinary permission bits before publication.
- `sys.copyTree(from, to)` copies regular files, directories and stored link text, without
  following links. It refuses to copy a directory into itself. It publishes the completed tree
  with one rename.
- `sys.rename(from, to)` opens the two parent capabilities. `dir.renameTo(destination, from,
  to)` gives the same confined operation between existing grants.
- `sys.move` uses a durable tree copy, then removes the source, when the rename gives `EXDEV`.
- `dir.readLink` reads stored link text. `dir.makeLink` stores that text without resolving it.
- File and tree publication share the same owner of rename and parent-directory sync. Failed
  private trees are removed without a change to the destination.
- Traversal keeps one bounded cursor page for each directory depth. Regular file data uses
  bounded stream buffers.

### Touch and append

- `sys.touch(path)` updates an existing writable file through its descriptor. It does not
  create a missing file.
- `stream.setMode(mode)` and `stream.touch()` require write authority on the held file.
- `APPEND` is an open modifier that requires `WRITE`. POSIX `O_APPEND` implements it. Writes
  append, also after a seek to zero.
- `dir.appendFile(path, bytes)` uses this mode. It works with independent append writers
  without cooperative locks, and it does not replace an existing inode.

### `Dir` operations

`dir.open(path, READ | WRITE | CREATE | TRUNCATE)` opens a file below `dir`. Paths are
relative and never leave the directory: no `..`, no absolute paths and no symbolic links.

| Operation | Meaning |
| --- | --- |
| `readFile`, `writeFile` | Whole files. |
| `makeDir`, `remove`, `list` | Directories. `remove` removes a file or an empty directory. |
| `readBounded(path, limit)` | Admits the size of an opened regular file before it allocates. Then it reads exactly that number of bytes from the same handle, and refuses more bytes. It closes the handle on success and on failure. A negative limit or a file that is too large gives `INVALID_ARGUMENT`. If the file becomes smaller or larger during the read, the result is `IO_FAILURE`. A concurrent change of the same size still requires a content digest of the caller. |
| `rename(from, to)` | Renames entries atomically inside the capability. |
| `replaceFile(path, bytes)` | Creates an exclusive 0600 staging file in the same directory, writes it, runs fsync, closes it, renames it over the destination, and syncs the parent directory. |
| `replaceWith(path, writer)` | The same publication protocol, for a bounded streaming writer. |
| `publishFile(path, bytes)`, `publishWith` | The same staging owner, with an atomic rename that does not replace. Existing files, directories and links stay unchanged. Concurrent publishers can admit only one final entry. If the OS has no such rename, the operation fails. It does not use check-then-rename. |
| `info(path)` | Examines an entry without opening it or following its final link. `""` examines the `Dir` itself. |
| `setMode(path, mode)` | Changes the bits of a file or directory. It refuses links and special files. |
| `sub(path)` | Delegates an existing directory without following links. A missing directory is `NOT_FOUND`. |
| `walk(path)` | Returns entry paths relative to the `Dir`, sorted depth-first. It excludes the start directory. It includes links, but does not traverse them. |
| `entries(path)` | A directory cursor. Refer to [Directory cursors](#directory-cursors). |

Replace and publish failures:

- A failure before the rename removes the staging file and keeps the old entry.
- A failure after the rename reports an uncertain publication. It does not remove the new entry.

`FileInfo` has:

- `size`.
- `modified`, in UTC milliseconds.
- `kind`: `"file"`, `"directory"`, `"link"` or `"other"`.
- `mode`: the POSIX permission bits, including the set-id and sticky bits (0 to 4095).

File streams return the same metadata. `sub` and `walk` accept `""` for the `Dir` itself.
No operation normalizes malformed paths or permits `..` or absolute paths.

### Directory cursors

`dir.entries(path): DirectoryEntries throws IoError` opens a confined directory cursor.

- `read(limit)` accepts 1 to 4096. It returns a maximum of that number of names. An empty
  result means the end.
- Names exclude `.` and `..`, must be UTF-8, and keep the traversal order of the OS.
- A delegated cursor keeps its directory descriptor after its parent capability closes.
  `close()` releases it.
- A concurrent change of the directory does not give a stable snapshot.
- `dir.list(path)` uses the same cursor and sorts the full listing in Gizlang. If you need
  bounded memory, use the cursor directly.

### Temporary directories and exit

`sys.temporaryDir()` returns a new private 0700 directory in the temporary folder.
`sys.temporaryFolder()` names that folder: `$TMPDIR`, else `TEMP` on Windows, else `/tmp`.
`sys.makeTempDir(prefix)` makes a named directory in it.

- When it closes, or when its owner task ends, its contents are removed recursively, without
  following links. The same resource destructor as World teardown does this.
- Close the temporary parent after its delegated files and directories. If you close it
  first, their names are removed, also when a delegated descriptor stays open.
- `dir.temporaryPath()` returns its absolute path, to pass to a child process. Ordinary and
  delegated `Dir` capabilities return `DENIED`.
- The path is valid only while the original temporary `Dir` stays open.

`sys.exit(code)` accepts 0 to 255. It ends the process without a print of the result of
`main`. It runs the cleanup of file and `Dir` resources, and kills the children that it has
not waited for, as the end of their owner task does. An invalid code is an `IoError`. No
cleanup is possible after an external SIGKILL.

## Streams, listeners and sockets

### Streams

A `Stream` is a file or a connection.

| Operation | Meaning |
| --- | --- |
| `read(limit)` | Reads. Empty at the end. |
| `readAll()`, `write(data)`, `close()` | Read all, write, close. |
| `info()` | Files only. The same `FileInfo`. |
| `seek(offset)` | Files only. |
| `readAt(offset, count)`, `writeAt(offset, data)` | Files only. pread and pwrite: they do not use or move the position of `read` and `write`, and several run at once on one file. `readAt` is short only at the end of the file. |
| `readMany(offsets, size)` | Files only. `size` bytes from each offset, in order, in one value: the scattered reads of an index walk in one call. On Linux they go to the device together in one io_uring submission of the calling thread. A part past the end of the file is an error. |
| `lock()` | Files only. An exclusive flock, without a wait. `true` when this process now holds it, `false` when another process does. It lasts while the file is open, so one server owns a data folder. |
| `timeout(ms)` | Connections only. After the timeout, a read or write that still waits fails with `TIMED_OUT`. Each connection has one timer that is armed again lazily, as the timers of nginx are. |
| `unread(bytes)` | Puts back the start of a message. Refer to [Many connections](#many-connections). |
| `duplicate(READ \| WRITE)` | Refer to [Descriptors](#descriptors). |

- A `Listener` has `accept()` and `port()`.
- `sys.listenUnix(path)` and `sys.connectUnix(path)` do the same over a Unix-domain socket.
  `port()` is 0. When the listener closes, its file is removed. An isolated process can reach a
  socket in its folder, or in the folder of its database, and nothing outside.
- A `Socket` (UDP) has `send(host, port, data)`, `receive(limit)` (a `Datagram` with the
  `host` and `port` of its sender) and `port()`. On Linux `segment(size)` cuts one send into datagrams of SIZE bytes
  (UDP GSO), `pace(bytes)` spaces what it sends at BYTES a second (fq) and `buffers(bytes)` sizes both kernel buffers.

### Errors and ownership

- Failures that the program must handle are `IoError` values that the call throws. Its `message()` names the cause.
- `NOT_FOUND`, `DENIED`, `BAD_PATH` and `TIMED_OUT` name the codes that a caller can tell apart.
- Every handle belongs to the task that opened it, and closes when that task ends. A use of a
  closed handle is fault 14.
- `stream.detach()` gives a TCP stream to no task, thus it stays open after its task ends. `stream.adopt()`
  gives it to the calling task. The client `Pool` of `gizlang/http` keeps its idle connections in this way.
- `stream.last()` gives a file or TCP stream to the root task of its thread: it stays open after its task ends
  and closes when the thread ends. The page cache of `fs/disk.giz` keeps the files that its read tasks open in this way.
- I/O suspends only the calling task. When the task is cancelled, its pending operation is cancelled.
- A handle has one pending operation at a time. A second operation from a different task fails
  immediately (busy). Thus one task accepts connections and gives them to other tasks.
- For files and imported native descriptors, `close()` returns `false` while an operation is pending. Seek, read, write
  and sync refuse concurrent use with busy. Finish the pending operation before you close.
- A positionless OS read that has already started can need input or the end of input to
  finish, also after the task is cancelled.

### Descriptors

`sys.importDescriptor(fd, READ | WRITE)` duplicates a descriptor that an authorized native OS
ABI gave, into a stream that a task owns.

- It verifies the requested access against the actual descriptor.
- It refuses directories and invalid modes.
- The caller keeps the ownership of the original descriptor. When either duplicate closes,
  the other stays open.
- Device integrations can use the same API.

`stream.duplicate(READ | WRITE)` gives file streams and imported native-descriptor streams
independent I/O ownership. It narrows the permissions when you request it.

- Each duplicate has its own pending-operation slot and a copy of the logical file cursor.
- The OS open-file description state is shared. This includes flock ownership and the
  behavior of positionless devices.
- It refuses TCP, TLS and in-process streams. It cannot bypass TLS or broaden an existing capability.

## TLS

`gizlang/tls` secures a TCP `Stream` in place with the Gizlang TLS 1.3 and 1.2 engines of `sdk/net/tls.giz`, on every
target ([RUNTIME](runtime.md#without-a-system-c-library)). The runtime links no OpenSSL.

```typescript gizlang
import {System, Stream, IoError} from "gizlang/system";
import * as Tls from "gizlang/tls";

/** A TLS stream to example.com. */
export function secure(): Stream throws IoError {
    return Tls.client(sys.connect("example.com", 443), "example.com");
}
```

| Function | Meaning |
| --- | --- |
| `Tls.client(stream, host)` | Verifies the server against the trusted roots of the system, and checks that its certificate names `host`. |
| `Tls.clientTrusting(stream, host, pem)` | Trusts only the given certificates. It refuses an empty explicit authority. |
| `Tls.credentials(chainPath, keyPath)` | Reads absolute PEM paths and validates the chain and private key. Returns shared `Credentials`. |
| `Tls.credentialsOf(chain, key)` | The same from PEM values, such as a certificate that `gizlang/acme` issued. `reload` has no files to read for them. |
| `credentials.replace(chain, key)` | Validates PEM bytes, then swaps the TLS context atomically. A failed replacement keeps the current context. |
| `credentials.reload()` | Reads the configured files and replaces the context. |
| `Tls.server(stream, credentials)` | Secures any accepted byte stream with the current credentials. |
| `Tls.serve(listener, credentials, handler)` | Serves HTTPS with the handler of [HTTP serve](../reference/language.md#gizlanghttp); `Tls.serveStreamed(listener, credentials, handler, onHead)` adds its request-head hook. ALPN offers h2 and http/1.1, so a browser can choose HTTP/2. |
| `Tls.authority(pem)` | An explicit trust authority. |
| `Tls.openUrlTrusting(system, url, request, pem)`, `openAtTrusting` | HTTPS with explicit trust. `openAtTrusting` takes an admitted connection address. |

- After the handshake, the stream reads and writes through TLS. `close()` sends close_notify first.
- Handshake and certificate failures are `IoError` values that name the TLS alert or the X.509 error.
- Keep the task that creates `Credentials` alive while servers use it. The runtime releases
  the context when that task ends, after its child tasks settle.
- Replacement affects subsequent server connections. Existing connections keep their context.
  A listener needs no restart. Write both files before `reload`, or call `replace` with both PEM values.

### Explicit trust

- The authority owner admits 1 to 65,536 UTF-8 bytes that contain only public PEM CA
  certificates and white space.
- It refuses leaf certificates, private keys, and malformed or trailing content.
- It uses the same certificate parser as the handshake.
- Explicit trust refuses empty bundles and HTTP before it connects. It checks the URL host. It
  never uses the system roots in place of the given authority.
- `client` is the separate operation with system roots.
- `tests/sdk/tls/authority/run.giz` verifies these limits and real TLS requests
  with the test credentials on Linux.

### System roots

`Tls.client` and `clientUnchecked` without an authority use the trust of the system (`runtime/tls.c` `engines_init`):

- Linux and other Unix systems: `SSL_CERT_FILE` and `SSL_CERT_DIR` when set, else the first CA bundle the
  distribution has (`/etc/ssl/certs/ca-certificates.crt` and its kin), read once per process, at most 4 MiB.
- Windows: the certificates of the system ROOT store.
- macOS: `SSL_CERT_FILE` and `SSL_CERT_DIR` when set, as on the other Unix systems. Else the engine checks the
  handshake, then `SecTrust` with the SSL policy for the host
  judges the server's chain before the program reads a byte. It copies no anchors, and native intermediate fetch is
  off. It takes at most 32 certificates of 65,536 DER bytes each. The evaluation runs on the libuv worker pool, and
  only the calling task waits; a running evaluation cannot be interrupted.
- Explicit authority keeps its own PEM policy on every system.

## Many connections

A server with many connections keeps them in a `Ready` set, not in a task for each
connection, as nginx keeps them in epoll. One task, or a few, can serve thousands of
connections in this way (`serve` of `gizlang/http`).

1. `ready(idleMs)` makes a set. It grants nothing.
2. `set.accept(listener)` accepts into the set.
3. `set.wait()` returns the next connection that has bytes or has ended. The data is read
   ahead, so its `read` returns immediately.
4. The connection now belongs to the task that took it (a handler fault closes it).
5. `set.watch(stream)` gives it back, to be reported one more time.

`set.channel(c)` puts a crossing channel in the set, with no socket. Watch the stream that it returns.
`set.wait()` returns that stream, one time for each watch, when a different thread sent a value or closed the
channel. Drain the channel with `Task.tryReceive`, then watch the stream again. One set watches a channel. A
hand-off from a different thread and its reply cost approximately 4 µs, with no system call for each value.

`stream.unread(bytes)` puts back the start of a message that a parser cannot finish yet. Those
bytes are read first, but they do not report the connection again. If the connection ends, or
stays silent longer than `idleMs`, the reads report that.

### A server of your own protocol

`serveConnections(set, turn)` is the one scheduler of every server here (`Http.serve` is a `turn` on it). Fill a `Ready` set
with `set.accept(listener)`; `turn(stream)` reads what the connection sent, answers, gives the connection back with
`set.watch(stream)` (or closes it) and returns the number of requests it served. It starts `WORKERS` tasks and adds one when a
connection is taken while none waits, up to `MOST_WORKERS`. A fault in a turn ends only its connection. When the listener closes,
the turns in flight finish and the call returns the sum. `tests/sdk/system/protocol` is a complete line protocol.

### Behind a balancer (PROXY protocol)

A TCP balancer (HAProxy, AWS NLB, nginx `proxy_protocol on`) writes a PROXY header (version 1 or 2) first on each connection it
forwards. `listener.proxyProtocol(true)`, set before the first accept, makes `Http` read it: the client address in the header becomes
`stream.peer()` and `Http.PEER_HEADER`, once for the connection. A connection without a header is closed, and a header later in the
connection is not HTTP. A LOCAL or UNKNOWN header (the balancer's health check) keeps the socket's peer. `Server.Serving.proxyProtocol`
does this for `Server.listen`. Turn it on only for a port that nothing but a balancer can reach, since a client could write the header itself.
`proxyHeader(bytes)` parses a header for a protocol of your own; the header must come whole in the first read (it is at most 536 bytes).

### One reactor for each core

`serveThreads(count, work)` runs `work(own, i)` for `i` in `0..count`: index 0 on the calling thread, the others on
threads of their own (`Task.thread`), each with its own `System`, `Ready` set and memory. Each call listens on the same port with
`listenShared`, and the kernel spreads the connections among them. This is the way for a server of any protocol, not only HTTP:

```typescript gizlang
import {System, IoError, serveThreads} from "gizlang/system";
import * as Task from "gizlang/task";
import * as Http from "gizlang/http";

function handlerOf(): (request: Http.Request) => Http.Response {
    return (request: Http.Request): Http.Response => { return Http.text(200, "hello"); };
}
function main(): void throws IoError {
    const port = 8080;
    const ended = serveThreads(Task.cores(), (i: i64): i64 throws IoError => {
        const listener = sys.listenShared("0.0.0.0", port);
        return Http.serve(listener, handlerOf());   // or your own loop over ready(), accept and wait
    });
    console.log(`${ended} requests`);
}
```

- It returns the sum of the counts, or throws the first error. A thread that faults is `IO_FAILURE`.
- Make the handler (and any connection to a database) inside `work`, for each thread. A `Ref` or a handle of one thread is not
  reachable from another one. State that every thread sees lives in a database.
- A listener handed to the process (`sys.handed`) is index 0's, so it must be made with `listenShared`: the other threads join its port.
- `Server.listen` does this with `Serving.threads` (default `Task.cores()`).

### Which servers are alive (`gizlang/mesh`)

`Mesh.join(id, host, port, meta, seeds, intervalMs, holdMs)` makes this process a node of a service. Each interval it exchanges
its view with every node it knows (and the seeds) in one short TCP connection. A node not heard of for `holdMs` is dead.

- `mesh.alive()` lists the live members, this node first.
- `mesh.owner(key)` is the live member with the highest hash of (member, key) (rendezvous hashing). A join or a leave moves
  only the keys of that member, and all nodes with the same view agree.
- `mesh.leave()` stops answering and probing, and tells each member, which drops the node at once. Close the listener of the service first: the requests it answers still finish.
- `Http.Balancer.follow(mesh.alive())` makes the live members the upstreams of a balancer, at the port in their `meta`. `tests/sdk/http/cluster` is a service of three servers where one leaves and no request is lost.
- `meta` is one word that the node tells the others, such as the port of its service. A mesh belongs to the thread that made it.

### Worker processes

`GIZLANG_WORKERS=N` (or `auto`, one for each CPU) runs `main` in N processes, as nginx runs workers.

- Each worker has its own memory and event loop.
- Listening sockets share their port, and the kernel distributes connections among the workers.
- The first process forwards SIGINT and SIGTERM to the workers, and exits with the first failure.
- Workers share nothing else. State between them goes through a store or messages.

## Processes and standard streams

### Standard streams

`sys.stdin()`, `sys.stdout()` and `sys.stderr()` give `Stream`, or throw `IoError`.

- Reads, also from piped stdin, suspend only the calling task.
- When you close one, its capability closes. The standard descriptor of the process stays
  available to inherited children.

### Spawn

`sys.spawn(program, args, options)` finds `program` in `PATH` and gives `Child`, or throws `IoError`.
Arguments are passed literally, without a shell.

A child ends with the process that started it, also when that process is killed (`SIGKILL`, out of memory). The
program's own executable starts first as `gizlang:exec-child:PID PROGRAM ARGS…` and execs `program` with the same
process id (runtime/process.c `exec_child`).

- On Linux the child takes the parent-death signal first: the kernel sends it `SIGTERM` when the process ends, and
  when the OS thread that started it ends (the thread of a `Task.thread` whose work faulted, whose World and its
  children end with it).
- On macOS the child first forks a guard that launchd adopts. The guard waits with kqueue, and sends the program
  `SIGTERM` when the process that started it ends first.
- On Windows libuv puts the child in a job object that ends it when the process ends.

A process that the child starts in turn (a shell's `cmd &`, `setsid`) is not its child and keeps running. A Gizlang
library in another program starts children as they are.

`spawnOptions()` starts with inherited streams, the current working directory and the
current environment. A `SpawnOptions` has:

| Field | Meaning |
| --- | --- |
| `stdin`, `stdout`, `stderr` | `Stdio.inherit()`, `Stdio.pipe()`, `Stdio.ignore()` or `Stdio.stream(stream)`, independently for each. |
| `cwd: Option<string>` | The working directory. |
| `environment: Vec<string>` | Additions written as `NAME=value`. The last addition replaces that name. |
| `isolated: bool` | Refer to [Isolation](#isolation). |
| `handed` | Refer to [Handed resources](#handed-resources). |
| `limits` | Refer to [Resource limits](#resource-limits). |
| `detached: bool` | The child runs in a session of its own and outlives this process: neither its exit nor the `Child`'s end stops it (`giz profile start`). |

`Stdio.stream(stream)` gives a native file or an imported descriptor to the child as the
selected standard descriptor. It requires the corresponding read or write access, and the
full physical access rights of the OS descriptor, as a stream grant does. Native child code
can use either direction, whatever the standard name of the descriptor is. Thus a narrowed
capability cannot export broader access.

```typescript gizlang
import {System, IoError, SpawnOptions, Stdio, spawnOptions} from "gizlang/system";

export function runBoth(): i64 throws IoError {
    const output = sys.run("printf", ["hello %s", "world"]);
    const defaults = spawnOptions();
    const options: SpawnOptions = { ...defaults, stdin: Stdio.pipe(), stdout: Stdio.pipe() };
    const child = sys.spawn("cat", [], options);
    console.log(string(output.stdout));
    return child.wait().exitCode();
}
```

### Child processes

A `Child` has:

- `stdin()`, `stdout()` and `stderr()` as `Option<Stream>`. Only piped streams are present.
- `pid()`.
- `wait(): ExitStatus throws IoError`. A wait suspends only its caller, and you can repeat
  it. `ExitStatus.code(n)` is a normal exit. `ExitStatus.signal(n)` is a signal that ended the child.
- `kill(signal): bool throws IoError`.
- `close()`: kills and reaps a child that still runs.

The child and its pipes belong to the task that spawned them. When that task ends, it kills
and reaps a child that still runs.

`sys.run(program, args)` is written in Gizlang over spawn and tasks. It ignores stdin, drains
both output pipes concurrently, closes them, and gives `Output`, or throws `IoError`, with
`status`, `stdout` bytes and `stderr` bytes.

### Signals

A program reads process signals as a stream in a task. It does not install handlers:

```typescript gizlang
import {System, TERM, INT, HUP} from "gizlang/system";

function main(): void {
    const signals = sys.signals([TERM, INT, HUP])!;
    // ... start the server tasks ...
    const first = signals.next()!;   // the task waits here
    // Write a checkpoint, close the listeners, then return.
}
```

- `sys.signals(ids)` gives `Signals`, or throws `IoError`. The ids are the Linux signal numbers (`HUP`, `INT`,
  `QUIT`, `USR1`, `USR2`, `TERM`, `WINCH` are named; the runtime maps them on other platforms): every signal a
  handler can catch except `CHLD` (child processes use it) and the faults `ILL`, `BUS`, `FPE` and `SEGV`.
  Another id gives `EINVAL`. On Windows only `INT` and `TERM` come.
- `next(): i64 throws IoError` gives the next signal that the program has not read yet. It
  suspends only its caller. A signal that comes when no task reads is kept for the next read.
  If the same signal comes two times before a read, the program can see it only one time,
  because the kernel keeps one pending signal of each kind.
- After a program subscribes to a signal, that signal does not stop the program. The program
  stops when `main` returns.
- `close()` stops the subscription. A task that waits in `next()` then gets an error. The
  subscription also closes when the task that opened it ends.

The runtime installs one handler for each signal. The handler only counts the signal and wakes
the event loop of each reader, so no Gizlang code runs in a signal handler. The runtime does not
use `signalfd`: `signalfd` needs the signal blocked in all threads from the start of the process,
and threads that the runtime does not start (the libuv pool, a host program) do not block it.

### Isolation

`isolated: true` starts a Gizlang program on Linux that is confined to `cwd`. `cwd` is
required. Before any of its code runs, the program:

1. Moves into its own user, mount, network, IPC, UTS, cgroup and PID namespaces.
2. Makes `cwd` its whole file system, and mounts `cwd` noexec.
3. Drops every capability.
4. Installs a seccomp filter. The filter refuses mounts, namespaces, credentials, kernel
   modules, tracing, bpf, perf, userfaultfd, keyrings, io_uring and new machine code
   (executable memory that is not from a file, `mprotect` to executable, memfd).

The implementation is `runtime/isolate.c`.

- The network of the program has only its own loopback up, which routes no address outside. Its
  threads can talk over 127.0.0.1, but only its pipes, the listeners
  that it was given and unix sockets in its folder reach anything outside.
- No process outside is visible or can receive a signal. This is important because every app
  runs as the same user.
- The process that its parent started waits outside. It relays SIGTERM, SIGINT, SIGHUP,
  SIGQUIT, SIGUSR1 and SIGUSR2. It ends with the status of the program, or 128 + the signal
  when a signal ended the program.
- Where the kernel cannot do this (no unprivileged user namespaces), the child exits with 71
  without running. It never runs without confinement (`tests/tools/isolate`).

> **Warning:** Run each tenant in a separate process.

### Confinement

`confined: Confinement(reads, writes, network)` confines a child that runs untrusted content but
needs the network, such as a browser's renderer (`browser/renderer.giz`) or an agent's command
(Agent isolation). It works for every program, not only a Gizlang one.

```giz
let o = spawnOptions();
o.cwd = work;
o.confined = { reads: ["/"], writes: [work, "/tmp"], network: false };
const ran = sys.ranBounded("/bin/sh", ["-lc", "make"], o, undefined, { milliseconds: 60000, outputBytes: 1048576 });
```

| Field | Meaning |
| --- | --- |
| `reads` | Paths that the child may read and execute (Linux). On macOS and Windows every file is read; on Windows these are the folders whose Low label is taken away before and after the child, so that only `writes` are labeled while it runs. |
| `writes` | Paths that the child may also write, make, remove and control. On Windows `%LOCALAPPDATA%\Temp\Low` is added and named by `TEMP` and `TMP`, as a Low process writes no other temporary folder. |
| `network` | False: the child reaches no network. |

`System.spawn` passes them as the internal variables `GIZLANG_CONFINE_READ`, `_WRITE` and
`_NETWORK` ([settings](../reference/settings.md)), which it takes out of `environment`. The child
starts as the runtime's own executable first (`runtime/io.c`): that step confines itself, then
becomes the program (Linux, macOS) or starts it (Windows), so the child never runs unconfined. A
child that cannot start that way is refused (`EPERM`), and so is a `detached` one on Windows, whose job would end
it; on Linux and macOS a detached child is confined the same way and outlives this process. A Gizlang program started with the
variables by another program confines itself before any of its code runs, while it has one
thread. The variables are removed, so what the child starts is confined the same way but not told
so.

| System | Files | Network off | Other rules |
| --- | --- | --- | --- |
| Linux | Landlock (Linux 5.13 and later; renames between folders from ABI 2, truncation from ABI 3, device ioctl from ABI 5, where the kernel has them): read and execute only below the read paths, write only below the write paths. A path that does not exist is skipped. A kernel without Landlock leaves files as they were. | seccomp refuses IPv4 and IPv6 sockets (EACCES); unix sockets stay. | no_new_privs, and the seccomp filter of [Isolation](#isolation) without its socket and machine-code rules. |
| macOS | A sandbox profile (`sandbox_init`): writes only below the write paths, the temporary folders (`/private/tmp`, `/private/var/folders`) and the terminal devices. Reads are not limited. | The profile refuses IP connections in and out. | |
| Windows | The child starts again (or starts the command) at Low integrity, in a job that ends with its first step, and ends with its status. The read folders lose their Low label; each write folder is labeled Low, inherited below it; after the child the read folders lose it again. So a Low process writes only in the write folders. Reads are not limited. | Not available: the network stays. | When the parent kills the child, the parent takes the labels away (`runtime/io.c`). Two commands at once in one folder: the first to end takes the label away from the other, which then cannot write there (it fails safe). |

If the child cannot be confined it exits with 71 without running; if the command does not
start, with 127. A browser's renderer reads the system's folders, its program's folder, the
runtime's cache and the fonts, and writes only its frame folder, the sound output and the GPU.
Of `/dev` it opens only those and the null, zero and random devices: no camera, microphone,
disk or terminal. When the user lets a page use a camera or microphone, the window opens it and
hands the renderer the open descriptor over a unix socket (descriptor 3,
`Native.sendDescriptor` and `receiveDescriptor`). The renderer of a `file:` page reads every
file outside `/dev` (`tests/browser/renderer.test.giz`).

### Handed resources

`handed: [ProcessGrant.listener(listener), ProcessGrant.stream(stream), ...]` explicitly
grants a maximum of 16 resources to any child, isolated or not.

- Both kinds use descriptor slots 3, 4, ... in list order.
- A Gizlang child takes a listener one time with `sys.handed(index)`. Native consumers use the
  descriptor ABI.
- Stream grants must keep the full access rights of the actual descriptor. A narrowed
  capability cannot export broader OS access.
- The parent keeps its own resource.
- Listeners stay bound to the network of the parent. Thus an isolated child can serve
  connections that it cannot open itself.
- Until the parent calls `accept`, connections go to its children (`start_listening` in `runtime/io.c`).

### Isolated live host

The live host (`_live-host`, which `giz live` and the web stack run) keeps its builder
outside when it is spawned isolated.

- The builder watches the sources and runs the compilers.
- Only the forked host, which loads generations and runs the program, is confined.
- Its work folder must be inside `cwd`. It is the only folder from which the host can execute
  files, and it is read-only there. Thus the host runs only code that its builder wrote
  (`runtime/live.giz`).

### Resource limits

`limits: Limits(memory, cpu, processes)` runs a Gizlang child in its own cgroup (v2) below
the cgroup of the spawner. The units are bytes, thousandths of a core, and processes and
threads. 0 leaves a limit off.

- The cgroup of the spawner must be delegated (systemd `Delegate=yes`). The first time, the
  processes of the spawner move to a leaf `self`.
- The child moves itself in before any of its code runs. Thus nothing that it forks starts
  outside. If it cannot move in, it exits with 71.
- When it uses more than its memory, the whole cgroup is killed. It gets no swap (`memory.swap.max` 0).
- When the child ends, what it left running is killed and the cgroup is removed.
- A live host's limits are its program's: only the forked host enters them. Its builder and compilers stay outside, so
  a compile that needs more memory or cores than the program has still builds (`tests/tools/isolate`).
- Where the cgroup of the spawner is not delegated, the spawn fails (`tests/tools/isolate`).

## Native functions

[The C and C++ guide](../guides/c-cpp.md) gives the rules for programs: C and C++ files, declarations, types,
callbacks and authority. This section says how they work.

- A declared C function (`declare function ... from "LIBRARY"`) is linked with `-lLIBRARY`. The compiler calls it with
  the C ABI (compiler/runtimecall.giz `nativeCall`). Each argument becomes its C type in a stack frame of its own.
  Out-parameters and structs are read back into their locals after the call, and string copies are released.
- A callback is a C-ABI trampoline (`emitCallbacks`). It finds the calling task's status and context in
  `@gizlang_native_frame`, which the native call sets. Once anything has failed, it returns 0 without running. The
  native call propagates the failure when C returns.
- The checker gives a C call that can fault (a narrowed, string or callback parameter, or a string result) the effect
  `fail` in its caller (effects.giz `rowCallMask`), so callers check the status after it.
- A C or C++ file is read by clang (tools/cli/cfiles.giz, the one owner of how C and C++ meet Gizlang). Its
  angle-bracket includes are read from a precompiled header, and clang dumps only what the file's own text declares.
  The CLI writes the Gizlang module of the declarations and a shim object, and caches both by the file's bytes, the
  flags and the files it includes in quotes.
- A shim is a C function of that object that takes pointers and scalars only. It calls what a declaration cannot call
  as it is: a struct by value, a `static inline` function, every C++ function. A C++ shim also catches the exception.

### JavaScript and Python

A program calls JavaScript, TypeScript and Python in its own process through the library
`gizvm` (`vm/main.giz`). The VM runs them ([VM](vm.md)). No other process starts.

```typescript
import * as Vm from "@giz/vm";
import {Value} from "@giz/vm";

function base(path: string): string throws string {
    return Vm.javascript().load("node:path").call("basename", [Value.text(path)]).toText();
}
```

- `Vm.javascript()` and `Vm.python()` open the realm of the language. A process has
  one of each. The first open starts it. TypeScript runs in the JavaScript realm.
- `Realm.load(SPEC)` gives a module, which loads once. JavaScript resolves SPEC as Node does
  from the working folder (`node:path`, a package in `node_modules`, `./lib.ts`). Python
  takes a module name (`json`) or a file (`./model.py`). `Realm.module(NAME, SOURCE)` makes a
  module from source text, for example a text module of the program.
- A module, a function, a class and every other object come back as a handle
  (`Value.object`). `get`, `call`, `callNamed` (Python keyword arguments), `invoke` and
  `construct` use a handle. `release` frees it.
- Plain data is copied at each call: `none`, `boolean`, `integer`, `float`, `text`, `binary`
  (`Uint8Array`, `bytes`), `list` (an array, a list or a tuple) and `map` (a plain object, or
  a dict with text keys). A value in a cycle, or nested deeper than 64, stays a handle.
- A returned promise or coroutine is awaited. An exception in the realm is thrown as a
  `string`: its message and stack.
- Tasks enter a realm one at a time. Each task's stack is scanned by the VM's collector.
- A `declare function` from a runtime module (`from "node:path"`) is `E_MODULE`.
- `tests/vm/embed/main.giz` covers these rules.
- `Vm.web()` opens the Web realm: JavaScript as a page runs it, with no Node lib and no Node
  global. The host gives it its platform: `Realm.install(BIND)` calls BIND with the host API
  (`gizvm/host`), where the host makes the window, the DOM and the other globals of its
  scripts. `Realm.script(NAME, SOURCE)` runs a classic script at global scope, then its jobs.
  `Realm.run(MS)` runs the timers and jobs for at most MS milliseconds and stops the loop's
  wait. A module named by an http(s) URL resolves its imports as URLs, and a bare name (`react`)
  by `moduleResolve` in `gizvm/host` (a page's import map); `moduleSource` gives their source,
  and `importUrl` runs one. `script` (gizvm) runs a classic
  script from a host function, as a page runs one it inserts. GizBrowser
  (`browser/script.giz`) is the host; `tests/browser/script.giz` covers it. A `giz://NAME` module URL
  resolves as an http(s) one: it is a GizBrowser app's own site.
- `Vm.newWeb()` opens a Web realm for a new document, beside the documents that live (the
  tabs of a window, an app's bar). Each takes the next free heap slot, so nothing of one document
  reaches another. `Realm.close()` ends one: its state stops and its heap memory goes back to the
  system. `Realm.nextTimer()` says how long until its first timer is due, so a window that runs a
  page in real time sleeps that long. `tests/browser/view.test.giz` covers it.
- GizBrowser opens a realm only for a document that runs a script (a script element, a handler
  attribute, a `javascript:` URL, a GizApp app's custom elements). Its HTML responses are decoded before tokenization:
  a BOM precedes the HTTP charset, then a meta declaration in the first 1024 bytes, then Windows-1252. Classic scripts
  and style sheets inherit the document encoding when they declare none; module scripts use UTF-8. `gizlang/encoding`
  owns decoding and label aliases for UTF-8, UTF-16LE/BE, Windows-1252, EUC-KR (including Windows-949) and
  Shift_JIS. Invalid sequences become U+FFFD, or throw in the SDK decoder's fatal mode. Its EUC-KR and JIS X 0208
  indexes come from the WHATWG Encoding Standard and are reproduced by `tools/encoding/generate.giz` from the pinned
  upstream indexes. Other legacy encodings are not implemented.
- A GizApp app's page runs no script for its kernel:
  the engine is the host of GizApp's one kernel (`app/client/kernel.giz`, through `browser/client.giz`), and the view's loop takes the answers of its requests
  and its live channel. The user's input is the engine's in Gizlang either way
  (`browser/interact.giz`): the focus, a field's editing and undo, checkboxes, form submission,
  popovers and modal dialogs, their state in the Document. A page's scripts see each step as an
  event, which a handler may prevent; the prelude's element methods are bindings to it. A page
  with no script takes no VM memory: a renderer of a static page holds 2.4 MB of its own, not 14.

### Import limits

The `"imports"` field of a manifest entry limits what a module can reach to the modules that
it lists (`"gizlang/core"`, or a file by its path in the package, `"./stack.giz"`).

- The limit applies to imports, re-exports and qualified names (`_gizlang_sdk_text__join`,
  the import that the projection writes inline).
- Anything else is `E_MODULE` at the import, or an unknown name.
- An entry with `"imports"` is code that the application does not trust, for example the test
  file of a hosted app that runs as the entry. Thus it too can declare C functions only with `"native"`.

A script folder can grant its own files in this way. Put a `package.json` in the folder that
lists them by `"path"`, with `"imports"` or `"native"` and no `"sha256"`. `giz` pins the
files when it builds the script. Thus a host that writes a file and its grant again together
never sees them out of step. This is for a host that confines each app that it runs
(`tests/tools/scripts`).

## Rings

`System.ring(entries)` makes an io_uring of 128-byte submissions for passthrough commands
(`IORING_OP_URING_CMD`), such as NVMe passthrough. It is Linux only;
elsewhere it fails with errno 38 (`ENOSYS`). An isolated process cannot make one: its seccomp
filter refuses io_uring.

| Item | Meaning |
| --- | --- |
| `ring.command(fd, op, userData, w0, w1, w2, w3)` | Queues command `op` on descriptor `fd` with `userData` (0 to 2^31 - 1) and 32 bytes of command data in four little-endian words. False when the ring is full. |
| `ring.enter(wait)` | Submits the queued commands and waits until `wait` completions are ready (0: no wait). Gives the number submitted. An interrupted wait fails with errno 4 (`EINTR`); call it again. |
| `ring.next()` | The oldest completion, consumed: `{userData, result}` (`result` below 0 is -errno), or none. |
| `ring.dispose()` | Closes the ring. |
| `sys.mapShared(fd, offset, length, writable = false, alignment = 1)` | `length` bytes of `fd` from `offset`, mapped shared and read-only unless `writable`, at an address that is a multiple of `alignment` (a power of two; 1 for any; above 1 on Linux only). Two processes that map one file share its bytes, on every system. Gives the address, which `Native.readInto` reads. `sys.unmap(address, length)` unmaps it. |
| `sys.pageSize()`, `sys.processId()` | The page size in bytes, and the id of this process. |

A ring belongs to one thread: its submitter and its reaper.

## Live state

`Live.state(name, initial)` from `gizlang/live` returns the managed object (`Ref<T>`) bound to
`name`. The first time, it creates the object from `initial`. Under `giz live`, every
generation sees the same named state.

```typescript gizlang
import * as Live from "gizlang/live";
import * as Memory from "gizlang/memory";
type Counter = { count: i64; label: string; };   // label added while running
function step(): i64 {
    const state = Live.state("counter", Counter(0, "new"));
    const c = Memory.load(state);
    Memory.store(state, Counter(c.count + 1, c.label));
    return c.count;
}
```

When a generation changes the type of the state, the stored value moves into a new object:

- Each field whose name and type are unchanged keeps its value. A field that `giz edit`
  renamed keeps its value through its `@was` doc tag.
- Each other field gets its value from `initial`.
- A field whose value is not kept (removed, or with a changed type) is named on stderr:
  `gizlang: live state NAME: field F not kept: removed, or its type changed`. Thus a value is
  never dropped silently.
- A deployed host (`giz live --accept`, [CLI guide](../guides/command-line.md#deploy-to-a-live-host))
  keeps every field: it refuses a change that drops one. The bind fails, the stored value stays,
  and the generation that asked is withdrawn (`runtime/state.giz`, `runtime/live.giz`).

`Live.generation()` is the number of the newest generation (1, 2, ...; 0 outside a live host). A program that
keeps a value made at its start compares it to see that a new generation took over. `Live.made(make)` keeps what a
program makes from its code (a shell, routes, a handler): `renew` makes it again with the newest code once a newer
generation runs, and a failure keeps the value. `Live.kept(value)` is one that no generation changes.
`Live.reject()` withdraws the generation that runs when its startup failed: true on a deployed host (the one
before it serves again), false on a development host, which keeps the generation so the next edit can fix it.

A function is replaced only by a function with the same name and the same parameter and
result types, names included. Thus a call that already runs in old code continues to call old
code, and never receives a value of a changed type. A lambda is replaced the same way: its key is
its function's name, its place among that function's lambdas of the same types, and its layout,
captures included. A closure that an older generation made and still holds (a server's handler,
a callback) runs its lambda's newest code at its next call (`runtime/live.giz` gizlang_live_closure).
Called outside a live call, a closure does not hold its table: a closure that runs a server's loop
for the life of its thread serves each request with the newest generation. A lambda whose captures or types changed is a new one: the closures made before keep the old code.
A loop is the exception, since it can run for the life of the process: in a `while` whose condition or body can wait
(it does I/O, sleeps or calls a function value), each call by name takes the newest code of that function. So the loop
of a spawned task follows each swap, but the loop's own statements stay as they were when it began. A loop in a
function that `main` calls directly, without `Task.spawn`, is part of that one call and keeps its code: spawn it.

The task of an `async` call is part of its call: under `giz live` it keeps that call's code until it ends, even
when a newer generation runs. A spawned task or thread (`Task.spawn`, `Task.thread`) is work of its own: wherever
it starts, even inside a call, it takes the newest code at each request boundary. Thus work that lives as long as
its server (a serve loop, an accept loop, a renewal loop) is a spawned task whose body does not throw, and the
workers of `gizlang/http` serve each request with the newest generation. An async call's task that keeps old code
while a newer generation is published prints this notice once at a request boundary:

```text
gizlang-live: the task started at SITE still runs generation N, not generation M: it keeps the code of
the async call that started it until it ends (work that outlives a request, such as a serve loop, is a
spawned task: Task.spawn takes newer code)
```

### WebSocket compression

`Http.webSocket` accepts `permessage-deflate` (RFC 7692) when the client offers it. It uses no context between messages
(`*_no_context_takeover`), and sends a message of 128 bytes or more compressed (RSV1). `Http.openWebSocket` offers it when its
headers carry `Sec-WebSocket-Extensions: permessage-deflate`; `send` and `receive` then compress and inflate on their own.

### gRPC and protobuf (`gizlang/grpc`, `gizlang/protobuf`)

`gizlang/protobuf` is the wire format: a message is a `Vec<Field>`; `encode` and `decode` convert it, `varintField`, `stringField`,
`messageField`, `packedField`, `fixed32Field` and `fixed64Field` make fields, and `last`, `all` and `unpacked` read them. The schema
stays in your code: you read the numbers you know and skip the rest.

`gizlang/grpc` runs gRPC on HTTP/2. A server is `Http.serve(listener, Grpc.service([Grpc.Method(path, handler)]))` over h2c, or over
TLS that chose h2. A handler gets the request and its messages, sends replies with `replies.send` as it makes them, and returns a
`Status`; the status goes out in the trailers (`Http.Exchange.trailers`). A client is `Grpc.dial(host, port)` (or `Grpc.use` on
a TLS stream) and `channel.call(path, messages, metadata)`, which sends the request messages and returns all replies: unary,
client-streaming and server-streaming calls fit. A call whose requests and replies depend on each other while it runs is not
supported. Messages are not compressed. `Http.openH2` is the HTTP/2 client under it.

### OCSP stapling

`credentials.staple()` asks the OCSP responder named in the certificate (its AIA extension) for the certificate's status, checks the
answer with `gizlang/crypto` `ocspSeconds` (signed by the issuer or a responder it signed for OCSP, good, current) and keeps it: a
client that asks for the status gets the answer in the TLS handshake.
The issuer must be the second certificate of the chain. It returns the seconds until the answer's next update; `Tls.keepStapled`
asks again at half that time, in a task of its own. Replacing the credentials drops the answer, since the certificate changed.

### QUIC

`gizlang/quic` is QUIC version 1 (RFC 9000) in Gizlang, on a UDP socket of `gizlang/system`. The TLS 1.3 engines of `gizlang/tls`
run in QUIC mode (`Tls.quicClient`, `Credentials.quicServer`, RFC 9001): they carry the transport parameters, send no record,
session id or ChangeCipherSpec, and hand their handshake bytes and secrets to the connection per encryption level. Packets are
protected with AES-128-GCM or ChaCha20-Poly1305 and their headers with AES or ChaCha20; a peer's key update is followed. Losses,
probe timeouts and the congestion window (NewReno) follow RFC 9002 in `gizlang/recovery`, a record of plain numbers that any
transport can keep. `Quic.listen(credentials, host, port, protocols)` gives an `Endpoint`: `accept()` returns each connection
whose handshake is done, and `Connection.acceptStream()` each stream its peer opens. `Quic.connect(host, port, name, roots,
protocols)` returns a client connection once its handshake is done. A `Stream` reads with `read()` (empty at its end; it throws
`StreamError` with the peer's code after a reset) and writes with `write(data, last)`, which waits while 1 MiB is still unsent.
An endpoint has a task that reads datagrams and one that runs the timers; a connection's state is one value that each step takes
and stores whole, so no task sees it half changed. Datagrams are at most 1200 bytes. A server sends at most three times what it
received until the client's address is proven, answers an unknown version with Version Negotiation, and keeps no Retry and no
0-RTT. Each side lets its peer open 100 streams of each kind and send 1 MiB per stream and 16 MiB per connection ahead of its
reader; a connection idle for 30 s ends.

### HTTP/3

`gizlang/http3` serves HTTP/3 (RFC 9114) over `gizlang/quic`. `Http3.open(credentials, host, port)` listens on UDP (host `""`
is every address, port 0 any) with the certificate of the TLS credentials and its aliases, and `server.serve(reply, head)`
answers every request with `reply: (Http.Request) => Http.ReplyPlan`, the same reply plans as HTTP/2 (`Http.replyOn`), until
`server.dispose()`. A request body streams through `head` (`Http.RequestHead`) like an HTTP/2 upload, or is read whole up to
`Http.MOST_BODY` without it. Header fields use QPACK with the static table only (the server announces a dynamic table of capacity
0). `Server.listen` with a domain opens HTTP/3 on the same port number over UDP, and the TLS answers carry
`alt-svc: h3=":PORT"; ma=86400`. A certificate that is renewed (`Credentials.replace`) reaches an open listener: the next
handshake offers it. `tests/sdk/http/http3.giz` runs a client and a server of its own against each other.

### Gateway

`gizlang/gateway` is a reverse proxy for a host: `giz tools/gateway/main.giz CONFIG.json`. The JSON file names the ports
(`http`, `https`, `host`), a `metrics` address, an absolute `accessLog` path (JSON lines, reopened every 30 s), a `challenges` folder
(HTTP-01 files for ACME, and every other plain-HTTP request is redirected to HTTPS when `https` is set), `headers` added to every answer,
`certs` (`names`, `chain`, `key`, or `names` and `acme` (`folder`, `directory`, `contact`) for a certificate that the gateway issues and
renews itself by HTTP-01 on the plain port: files `chain.pem` and `domain.key` in the folder; the first is issued before the ports open, the
others while the gateway serves (also one that a reload adds, which then loads with no restart); each is checked every 6 h, after a failure too, and
renewed in the last third of its life; the first is the default and the others are picked by the TLS server name, exact or `*.` wildcard,
for TLS and for QUIC), `limit` (`requests`, `windowMs`, `proxies`: at most that many requests from one client in the window, before any
route; the client is the peer, or the last `X-Forwarded-For` hop when the peer is one of `proxies`, whose `X-Forwarded-Proto` is also kept; over it, 429 with `Retry-After`; each
serving thread counts on its own, and a reload keeps the counts while the limit stays the same) and `routes` (`name`, `hosts`, `prefix`, `stripPrefix`, `upstreams`, `standby`, `holdMs`, `keepHost`, `headers`, `priority`, `responseMs`, `retry`, `errors`, `redirect`, `pathRegex`, `hostRegex`, `basicAuth`).
A route is chosen by `priority` (higher first), then host fit (exact 2, wildcard 1, any 0), then the longest prefix, on whole path segments.
`standby` upstreams get a request only when no upstream can take it. An upstream that refuses the connection is held back, and the
request goes to the next one, whatever its method, since nothing was sent. `responseMs` limits the wait for a response head. `retry`
(`attempts`, `statuses`) sends an idempotent request again, to the next upstream, when an upstream
answers with a listed status. `errors` (`statuses`, `upstream`) answers with the page the upstream serves at `/`, under the original
status, for a listed status or when no upstream can be reached (502). `redirect` (`to`, `status`) replaces the upstreams. `pathRegex` and `hostRegex` must also match the path and the host.
`basicAuth` (`realm`, `users`: htpasswd lines with `$2y$` (bcrypt, `Crypto.bcrypt`; checked once a password, then remembered by its SHA-256), `$apr1$`, `$1$` or `{SHA}` hashes; `Crypto.md5Crypt`) answers 401 without a listed login. The file is read
every 2 s: a changed file replaces the routes, a bad one is refused and the old routes stay; a changed certificate file is reloaded.
Each answer is relayed as the upstream sends it (`Http.Balancer.relay`: status and headers at once, then each body piece, no size
bound); an `Upgrade` request (a WebSocket) becomes a byte tunnel after the upstream's 101. The upstream gets `X-Forwarded-For`
(the peer appended to the client's chain), `X-Forwarded-Proto` and `X-Forwarded-Host`; other client-sent forwarding fields are dropped
(`Http.forwarded`). A request body that is chunked or of 256 KiB or more goes to the first upstream that can be reached as it arrives
(`Http.Balancer.forward`; chunked stays chunked, nothing is held, no size bound; a body sent cannot be sent again, so a failure after its
first byte is a 502); a smaller body is read whole before it is sent on. The metrics are `gateway_requests_total`
(route, status class), `gateway_request_seconds`, `gateway_unrouted_total` and `gateway_limited_total`. `tests/sdk/gateway` covers the file checks, routing, the limit, the
relay, the tunnel, the log, the metrics, the certificate choice and the reload.
