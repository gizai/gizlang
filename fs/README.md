# @vok/fs

VokFS (`fs/`): the distributed, content-addressed file, object, and block volume storage engine of Vok.

```ts
import * as Fs from "@vok/fs/fs";
import * as ObjectStore from "@vok/storage/object";
import * as Volume from "@vok/fs/volume";
```

## Layout

- `fs/disk.vok`, `fs/codec.vok`, `fs/ordered.vok`: raw disk and extent management, CRC-32C/SHA-256 verified page framing, and ordered key-value range trees.
- `fs/raft.vok`, `fs/ranges.vok`, `fs/node.vok`: Raft consensus state machine, multi-range placement, automatic scrubbing, lease handoff, and range split/merge orchestration.
- `fs/fs.vok`, `fs/volume.vok`, `fs/lifecycle.vok`: POSIX inode/directory state machine, snapshot-isolated block volumes, lease renewal, and object expiration/tiering lifecycles.
- `fs/object.vok`, `fs/bucket.vok`, `fs/s3.vok`: S3-compatible bucket/object store, multipart uploads, versioning, and SigV4-authenticated HTTP gateway.
- `fs/fuse.vok`, `fs/nbd.vok`: Linux kernel FUSE filesystem mount and Network Block Device (NBD) server.
- `fs/cli.vok`: the `vok fs` operational command-line interface for cluster topology, volume snapshots, and scrub verification.

## Documentation

- Guides: [storage guide](https://vok.sh/docs/platform/storage), [storage ranges](https://vok.sh/docs/platform/storage-range)
- Internals: [Storage internals](../docs/internals/storage.md)
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
