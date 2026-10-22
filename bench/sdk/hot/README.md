# SDK hot paths

The language maintainers own this benchmark. `run.giz` measures one SDK operation. It builds the
JSON input before the timed loop. The input has the fields of an HttpArena
catalog response. It does not use the external HttpArena dataset.

| Mode | Operation |
| --- | --- |
| `integer` | Write signed integers from -5000 to 4999. |
| `integer64` | Write 19-digit integers near i64's maximum. |
| `string` | Write a clean 28-byte string. |
| `escaped` | Write quotes, a backslash, a newline and UTF-8 text. |
| `small`, `gzip`, `large` | Gzip responses with 20, 50 and 80 items. |
| `deflate` | Write the raw DEFLATE stream for 50 items. |

## Run

Run these commands on `a build host`. The slot variable names the reservation. It
does not send the command to that host.

Build both versions with the same compiler, target and runtime. Use the portable
target and `GIZLANG_CPU=x86-64` for callgrind. Save the base
`sdk/core/json.giz` and `sdk/core/compress.giz` in `bench/.work/sdk-before/`. Copy
`run.giz` and `payload.giz` there. In these two copies, change the JSON and
compress imports to `./json.giz` and `./compress.giz`.

```sh
export GIZLANG_SLOT=a build host-18
export GIZLANG_BUILD="$PWD/../build-c12"
systemd-run --user --scope -q -p MemoryMax=6G -p MemorySwapMax=0 -p CPUQuota=400% sh -c '
  bin/gizstack build bench/.work/sdk-before/run.giz -o bench/.work/sdk-before-bin &&
  bin/gizstack build bench/sdk/hot/run.giz -o bench/.work/sdk-after-bin &&
  export GIZLANG_CPU=x86-64 &&
  bin/gizstack bench/sdk/hot/measure.giz bench/.work/sdk-before-bin bench/.work/sdk-after-bin
'
```

`measure.giz` runs callgrind with 100 and 200 compression operations, or 10000
and 20000 writer operations. It subtracts the instruction totals and divides
by the added operation count. Thus startup, input construction and the first
compression do not enter the instruction result. The loop, output allocation
and checksum do enter it. The tool also checks that the compressed size does
not increase by more than 2%. Writer checksums must agree.

Set `SDK_PAYLOAD` to a repository-relative file to measure another input.
`run.giz` also prints wall time in ns/op, from the SDK's millisecond monotonic
clock. Use long runs for this measure. Use instructions/op on a shared host.

The SDK has no compression level argument. The scenario test
`tests/sdk/compress/oracle` uses `gzip -dc` as an independent decoder for gzip
members and wrapped raw DEFLATE streams. Existing gzip golden cases fix the
output bytes.
