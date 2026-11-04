---
description: Inspect hardware, discover devices and choose the Gizlang API for GPU compute, sensors, audio, cameras and other devices.
---
# Hardware and devices

GizHW gives a program access to the machine's devices. Discovery, device permissions and compute support are
separate: seeing a GPU or NPU does not prove that a model can execute on it.

## Inspect the machine

Start with `giz doctor`. It reports the toolchain, system requirements, available GPUs and setup problems.
This program reads the platform and hardware-monitor sensors exposed by the operating system:

```typescript gizlang file="examples/tour/devices.giz"
// gizhw: the machine's devices and sensors, read from the operating system.
import {System} from "gizlang/system";
import * as Device from "gizhw/device";

function main(sys: System): void {
    console.log(Device.platform(sys));
    for (const s of Device.sensors(sys).valueOr([])) { console.log(`${s.device} ${s.channel} ${s.value}`); }
}
```

Save it as `devices.giz` and run `giz devices.giz`. Its output depends on the host. Containers may expose no sensors.
An empty list is not a claim that the host has no devices.

## Choose an API

| Task | Owner | Next step |
| --- | --- | --- |
| CPU features, caches and memory nodes | `gizlang/machine` | [System internals](../internals/system.md) |
| Discover devices, sensors and board readings | `gizhw/device` | [Hardware reference](https://gizstack.com/docs/reference/gizhw) |
| Allocate device memory and execute compute kernels | `gizhw/gpu`, `gizhw/kernel` | [GPU tensors](compute.md#step-2-the-same-work-on-a-gpu) |
| Tensor math, gradients and model execution | `gizai` | [Compute and generative AI](compute.md) |
| Cameras, audio, video codecs, input, TPM and RDMA | The corresponding `gizhw` module | [Hardware reference](https://gizstack.com/docs/reference/gizhw) |
| File, socket or process I/O | `gizlang/system` | [Language guide](language.md#files-and-the-network) |

Device nodes and drivers have operating-system permissions. Pass the required `System` or opened device to the
function that uses it. Grant access to the device you need rather than running an entire application as root.

## Check support and diagnose a failure

1. Confirm the device is visible inside the environment that runs the program.
2. Check its driver and device-node permissions with `giz doctor` and the operating system's tools.
3. Run the small example for the API you need before loading a large model.
4. Check the operation and model's backend requirements in [Compute and generative AI](compute.md).
5. When reporting a failure, include the toolchain version, device and driver, diagnostic and smallest program.

The [compute internals](../internals/compute.md) distinguish backend implementation and measured hardware results.
Do not infer physical-device support from a code-generation test alone.

## Freestanding CPUs and GizOS

The native compiler can also emit freestanding code for ARMv6, ARMv7, AArch64,
RV32, RV64, Xtensa LX7 and AVR. This is cross-compilation from the supported development
host; it does not mean the hosted SDK or every Gizlang application runs on each
chip. Use `gizlang/machine` `firmwareTarget` for CPU toolchain facts and
`gizlang/target` for machine operations. The compiler owns reset instructions and
ABI; the image owns board addresses, memory placement and which CPUs to start.
The [compiler contract](../internals/compiler.md#freestanding-and-kernel-images)
is the source for reset requests, linker symbols and PSCI startup.

`gizlang/linux` owns Linux LP64 wire identities, syscall-number decoding and
record packing for x86-64, AArch64 and RV64. A kernel decodes a native number to
a named operation before applying shared syscall policy. Seccomp still receives
the original number and audit architecture; a restarted call keeps its original
number. These ABI facts do not provide an MMU, signal frame, scheduler or driver
port for a different CPU.

RV32 and Xtensa have ELF32 wire identities and reviewed scalar syscall decoding
in the same module. Their process profiles provide native traps and return to
the kernel caller. Xtensa supports a Call0 kernel with windowed process code;
this does not provide FDPIC linking, libc, a filesystem or Bash by itself.

[GizOS](https://github.com/gizai/gizos) applies this boundary to one portable
terminal and one shared ARM framebuffer renderer. Its
[hardware matrix, reproduction command and capture gallery](https://github.com/gizai/gizos/tree/main/ports/bringup)
own the board-specific instructions, supported image formats and verified results.
That bring-up environment is separate from GizOS's full x86-64 kernel; emulator
success does not establish physical-board support, process isolation or Chromium
on those devices.

[View the actual Raspberry Pi Zero framebuffer](https://github.com/gizai/gizos/blob/main/docs/images/ports/pizero-live.png).
Native ARMv6 Gizlang code renders it through the BCM2835 mailbox. Captures remain
in GizOS; this guide links to their original files with the repository's access controls.
