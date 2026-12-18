---
description: Inspect hardware, discover devices and choose the Gizlang API for GPU compute, sensors, audio, cameras and other devices.
---
# Hardware and devices

GizHW gives a program access to the machine's devices. Discovery, device permissions and compute support are
separate: seeing a GPU or NPU does not prove that a model can execute on it.

## Inspect the machine

Start with `giz doctor`. It reports the toolchain, system requirements, available GPUs and setup problems.
[`examples/systems/devices.giz`](https://github.com/gizai/gizlang/blob/main/examples/systems/devices.giz) reads the platform and the hardware-monitor sensors
that the operating system shows: `giz examples/systems/devices.giz`. Its output depends on the host. Containers may expose no sensors.
An empty list is not a claim that the host has no devices.

## Choose an API

| Task | Owner | Next step |
| --- | --- | --- |
| CPU features, caches and memory nodes | `gizlang/machine` | [System internals](../internals/system.md) |
| Discover devices, sensors and board readings | `@giz/hw/device` | [Hardware guide](hardware.md) |
| Allocate device memory and execute compute kernels | `@giz/hw/gpu`, `@giz/hw/kernel` | [Device checks](#check-support-and-diagnose-a-failure) |
| Cameras, audio, video codecs, input, TPM and RDMA | The corresponding `@giz/hw` module | [Hardware guide](hardware.md) |
| File, socket or process I/O | `gizlang/system` | [Language guide](language.md#files-and-the-network) |

Device nodes and drivers have operating-system permissions. Pass the required `System` or opened device to the
function that uses it. Grant access to the device you need rather than running an entire application as root.

## Check support and diagnose a failure

1. Confirm the device is visible inside the environment that runs the program.
2. Check its driver and device-node permissions with `giz doctor` and the operating system's tools.
3. Run the small example for the API you need before loading a large model.
4. Check the drivers, memory and device types that your operation or model requires.
5. When reporting a failure, include the toolchain version, device and driver, diagnostic and smallest program.

The compute internals distinguish backend implementation and measured hardware results.
Do not infer physical-device support from a code-generation test alone.

## Freestanding CPUs

The native compiler can emit freestanding code for ARMv6, ARMv7, AArch64,
RV32, RV64, Xtensa LX7 and AVR. This is compiler-level freestanding code generation from the supported development
host; it does not mean the hosted SDK or `giz build --target` ships turnkey board firmware images for each
chip (`giz build --target` cross-links static Linux executables for `x86_64/aarch64/riscv64-unknown-linux-none`,
`x86_64-pc-windows-gnu`, and `aarch64-apple-darwin`). Use `gizlang/machine` `firmwareTarget` for CPU toolchain facts and
`gizlang/target` for machine operations. The compiler owns reset instructions and
ABI; the image owns board addresses, memory placement and which CPUs to start.
The [compiler contract](../internals/compiler.md#freestanding-and-kernel-images)
is the source for reset requests, linker symbols and PSCI startup.

`gizlang/linux` owns Linux LP64 wire identities, syscall-number decoding and
record packing for x86-64, AArch64 and RV64; it stays portable. Native code reads
the Linux structs (`timespec`, `iovec`, `msghdr`, `statx`, ...) through the
`@Packed` records of `gizlang/linux/abi`. A kernel decodes a native number to
a named operation before applying shared syscall policy. Seccomp still receives
the original number and audit architecture; a restarted call keeps its original
number. These ABI facts do not provide an MMU, signal frame, scheduler or driver
port for a different CPU.

RV32 and Xtensa have ELF32 wire identities and reviewed scalar syscall decoding
in the same module. Their process profiles provide native traps and return to
the kernel caller. Xtensa supports a Call0 kernel with windowed process code;
this does not provide FDPIC linking, libc, a filesystem or Bash by itself.
