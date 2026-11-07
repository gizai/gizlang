# gizhw

Hardware for Gizlang: the machine (CPU, caches, memory nodes), devices and their readings, GPUs and GPU kernels,
NPUs, input, video codecs, DRM, TPM and RDMA. Sound and cameras are the SDK's (`gizlang/audio`, `gizlang/camera`).

```ts
import * as Gpu from "gizhw/gpu";
import * as Kernel from "gizhw/kernel";
```

- `gizhw:NAME` is `hw/NAME.giz`. The library ships in the toolchain install.
- It imports only `gizlang:`.
- Docs: [hardware guide](../docs/guides/hardware.md), [compute guide](../docs/guides/compute.md), [compute](../docs/internals/compute.md) and [system](../docs/internals/system.md) design. Library rules: [packages](../structure/packages).
