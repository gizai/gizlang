# gizhw

GizHW (`hw/`): hardware discovery, telemetry, GPU compute kernels, hardware video codecs, and device interfaces for Gizlang.

```ts
import * as Gpu from "gizhw/gpu";
import * as Kernel from "gizhw/kernel";
import * as Machine from "gizhw/machine";
```

## Layout

- `hw/machine.giz`, `hw/devices.giz`: CPU topology, cache hierarchy, NUMA memory nodes, PCIe/USB enumeration, and thermal/power sensor readings.
- `hw/gpu.giz`, `hw/kernel.giz`, `hw/ptx.giz`, `hw/spirv.giz`, `hw/metal.giz`: unified GPU device management and native kernel compilation/dispatch over CUDA (PTX), Vulkan/ROCm (SPIR-V), and Apple Metal.
- `hw/codec.giz`, `hw/nvdec.giz`, `hw/vaapi.giz`, `hw/videotoolbox.giz`: hardware-accelerated H.264/HEVC/AV1 video decoding and encoding.
- `hw/npu.giz`, `hw/rdma.giz`, `hw/tpm.giz`, `hw/drm.giz`, `hw/input.giz`: neural processing units, InfiniBand/RoCE RDMA verbs, TPM 2.0 attestation, Linux DRM/KMS modesetting, and `evdev` input devices.

## Architectural Rules

- `gizhw:NAME` resolves to `hw/NAME.giz`. Audio and camera streams belong to the SDK (`gizlang/audio`, `gizlang/camera`).
- `hw` depends only on `sdk` and `sdk-format` ([packages](../structure/packages)).

## Documentation

- Guides: [hardware guide](../docs/guides/hardware.md), [compute guide](../docs/guides/compute.md)
- Internals: [compute](../docs/internals/compute.md) and [system](../docs/internals/system.md) design
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
