# @giz/hw

GizHW (`hw/`): hardware discovery, telemetry, GPU compute kernels, hardware video codecs, and device interfaces for Gizlang.

```ts
import * as Gpu from "@giz/hw/gpu";
import * as Kernel from "@giz/hw/kernel";
import * as Device from "@giz/hw/device";
```

## Layout

- `hw/device.giz`, `hw/bus.giz`, `hw/block.giz`: CPU/PCIe/sysfs device enumeration, bus discovery, and block device interfaces.
- `hw/gpu.giz` (facade over package-private `hw/gpu/*`): unified GPU device management, virtual-memory paging, buffer pooling, async transfers, profiling timeline, graph capture, auto-tuning, vendor BLAS, and multi-GPU P2P collectives over NVIDIA CUDA, AMD ROCm/HIP (`comgr`), and Apple Metal (`hw/metal.giz`).
- `hw/kernel.giz` (facade over package-private `hw/kernel/*`): portable GPU kernel IR (`ir`, `ops`, `warp`, `tma`, `mma`, `math`, `costs`), table-driven `TargetSpec` capability registry (`targets`), and native code generators (`emit_ptx`, `emit_amdgpu`, `emit_msl`, `emit`).
- `hw/codec.giz`: hardware-accelerated H.264/HEVC/AV1 video decoding and encoding.
- `hw/npu.giz`, `hw/amdxdna.giz`, `hw/rdma.giz`, `hw/tpm.giz`, `hw/drm.giz`, `hw/input.giz`, `hw/evdev.giz`: AMD XDNA 2 NPU driver, InfiniBand/RoCE RDMA device discovery, TPM 2.0 attestation, Linux DRM/KMS modesetting, and `evdev` input devices.

## Architectural Rules

- `@giz/hw/NAME` resolves to `hw/NAME.giz`. Submodules under `hw/gpu/` and `hw/kernel/` are package-private (`public: hw/*.giz`).
- Audio and camera streams belong to the SDK (`gizlang/audio`, `gizlang/camera`); domain-specific ML operators belong to higher-level packages.
- `hw` depends only on `sdk` and `sdk-format` ([packages](../structure/packages)).

## Documentation

- Guides: [hardware guide](../docs/guides/hardware.md), [compute guide](https://gizstack.com/docs/platform/compute)
- Internals: compute and [system](../docs/internals/system.md) design
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
