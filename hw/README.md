# @vok/hw

VokHW (`hw/`): hardware discovery, telemetry, GPU compute kernels, hardware video codecs, and device interfaces for Vok.

```ts
import * as Gpu from "@vok/hw/gpu";
import * as Kernel from "@vok/hw/kernel";
import * as Device from "@vok/hw/device";
```

## Layout

- `hw/device.vok`, `hw/bus.vok`, `hw/block.vok`: CPU/PCIe/sysfs device enumeration, bus discovery, and block device interfaces.
- `hw/gpu.vok` (facade over package-private `hw/gpu/*`): unified GPU device management, virtual-memory paging, buffer pooling, async transfers, profiling timeline, graph capture, auto-tuning, vendor BLAS, and multi-GPU P2P collectives over NVIDIA CUDA, AMD ROCm/HIP (`comgr`), and Apple Metal (`hw/metal.vok`).
- `hw/kernel.vok` (facade over package-private `hw/kernel/*`): portable GPU kernel IR (`ir`, `ops`, `warp`, `tma`, `mma`, `math`, `costs`), table-driven `TargetSpec` capability registry (`targets`), and native code generators (`emit_ptx`, `emit_amdgpu`, `emit_msl`, `emit`).
- `hw/codec.vok`: hardware-accelerated H.264/HEVC/AV1 video decoding and encoding.
- `hw/npu.vok`, `hw/amdxdna.vok`, `hw/rdma.vok`, `hw/tpm.vok`, `hw/drm.vok`, `hw/input.vok`, `hw/evdev.vok`: AMD XDNA 2 NPU driver, InfiniBand/RoCE RDMA device discovery, TPM 2.0 attestation, Linux DRM/KMS modesetting, and `evdev` input devices.

## Architectural Rules

- `@vok/hw/NAME` resolves to `hw/NAME.vok`. Submodules under `hw/gpu/` and `hw/kernel/` are package-private (`public: hw/*.vok`).
- Audio and camera streams belong to the SDK (`vok/audio`, `vok/camera`); domain-specific ML operators belong to higher-level packages.
- `hw` depends only on `sdk` and `sdk-format` ([packages](../structure/packages)).

## Documentation

- [Hardware guide](../docs/guides/hardware.md)
- Internals: compute and [system](../docs/internals/system.md) design
- Repository rules: [packages](../structure/packages), [contributor guide](../AGENTS.md)
