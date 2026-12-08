# @giz/hw

GizHW (`hw/`): hardware discovery, telemetry, GPU compute kernels, hardware video codecs, and device interfaces for Gizlang.

```ts
import * as Gpu from "@giz/hw/gpu";
import * as Kernel from "@giz/hw/kernel";
import * as Device from "@giz/hw/device";
```

## Layout

- `hw/device.giz`, `hw/bus.giz`, `hw/block.giz`: CPU/PCIe/sysfs device enumeration, bus discovery, and block device interfaces.
- `hw/gpu.giz`, `hw/kernel.giz`, `hw/metal.giz`: unified GPU device management and native kernel compilation/dispatch over NVIDIA CUDA (PTX), AMD ROCm/HIP (in-process LLVM IR via `comgr`), and Apple Metal (MSL).
- `hw/codec.giz`: hardware-accelerated H.264/HEVC/AV1 video decoding and encoding.
- `hw/npu.giz`, `hw/amdxdna.giz`, `hw/rdma.giz`, `hw/tpm.giz`, `hw/drm.giz`, `hw/input.giz`, `hw/evdev.giz`: AMD XDNA 2 NPU driver, InfiniBand/RoCE RDMA device discovery, TPM 2.0 attestation, Linux DRM/KMS modesetting, and `evdev` input devices.

## Architectural Rules

- `@giz/hw/NAME` resolves to `hw/NAME.giz`. Audio and camera streams belong to the SDK (`gizlang/audio`, `gizlang/camera`).
- `hw` depends only on `sdk` and `sdk-format` ([packages](../structure/packages)).

## Documentation

- Guides: [hardware guide](../docs/guides/hardware.md), [compute guide](../docs/guides/compute.md)
- Internals: [compute](../docs/internals/compute.md) and [system](../docs/internals/system.md) design
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
