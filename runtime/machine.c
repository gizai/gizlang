// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

/* gizlang/machine (sdk/core/machine.giz): what this machine is, detected, never inferred from a model name.
 *
 * gizlang_machine_cpu gives the architecture, then the instruction-set features as LLVM names them, separated by
 * spaces. On x86-64 the features stop at the level that code runs at (runtime/levels.c, GIZLANG_CPU): a program
 * capped at v3 sees no AVX-512, so every choice made from the list (a kernel, a unit's -march) obeys the one cap.
 *
 * gizlang_machine_topology gives lines of text that sdk/core/machine.giz reads:
 *   cpus LIST                 the CPUs this process may run on (its affinity)
 *   cache LEVEL BYTES LIST    one cache instance (data or unified) and the CPUs that share it
 *   node BYTES LIST           one memory node and its CPUs (LIST empty: memory with no CPUs, as CXL memory)
 * LIST is the kernel's form ("0-7,16-23"). Linux reads sysfs, macOS sysctl and Windows GetLogicalProcessorInformationEx
 * (a CPU's number there is its processor group's first number plus its bit in the group); elsewhere the text is empty. */
#include "runtime.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <pthread.h>
#if !defined(_WIN32)
#include <unistd.h>
#endif
#if defined(__aarch64__) && defined(__linux__)
#include <sys/auxv.h>
#endif
#if defined(__linux__)
#include <dirent.h>
#include <sched.h>
#endif
#if defined(__APPLE__)
#include <sys/sysctl.h>
#endif
#if defined(_WIN32)
#include <windows.h>
#endif

int64_t gizlang_machine_crypto(int32_t *status, Gizlang_Context *ctx);

typedef struct Text { char *data; size_t used, room; int failed; } Text;
static void add(Text *t, const char *s, size_t n) {
    if (t->failed) return;
    if (t->used + n + 1 > t->room) {
        size_t room = t->room ? t->room * 2 : 1024;
        while (room < t->used + n + 1) room *= 2;
        char *grown = realloc(t->data, room);
        if (!grown) { t->failed = 1; return; }
        t->data = grown; t->room = room;
    }
    memcpy(t->data + t->used, s, n); t->used += n; t->data[t->used] = 0;
}
static void adds(Text *t, const char *s) { add(t, s, strlen(s)); }
static void word(Text *t, const char *s) { if (t->used) adds(t, " "); adds(t, s); }

/* The facts, read once per process: the machine does not change under a running program, and a caller that sizes a
 * task's table to the cache asks again for each task. */
static Text cpu, topology;
static int text_failed;
static void cpu_text(Text *t);
/* "LABEL" then the CPUs set in ON (COUNT of them) as a LIST, then REST. */
static void cpu_list(Text *t, const char *label, const unsigned char *on, int count, const char *rest) {
    adds(t, label); int first = 1;
    for (int cpu = 0; cpu < count; cpu++) {
        if (!on[cpu]) continue;
        int last = cpu; while (last + 1 < count && on[last + 1]) last++;
        char range[32]; int n = last > cpu ? snprintf(range, sizeof range, "%s%d-%d", first ? "" : ",", cpu, last) : snprintf(range, sizeof range, "%s%d", first ? "" : ",", cpu);
        add(t, range, (size_t)n); first = 0; cpu = last;
    }
    adds(t, rest);
}
static void topology_text(Text *t);
static pthread_once_t read_once = PTHREAD_ONCE_INIT;
static void read_facts(void) { cpu_text(&cpu); topology_text(&topology); text_failed = cpu.failed || topology.failed; }
static void give(int32_t *status, Gizlang_Context *ctx, Gizlang_OwnedSlice *out, const Text *t) {
    out->address = 0; out->length = 0;
    if (text_failed) { *status = GIZLANG_FAULT_MEMORY; return; }
    void *data = gizlang_buffer_allocate(ctx, (int64_t)t->used);
    if (!data && t->used) { *status = GIZLANG_FAULT_MEMORY; return; }
    if (t->used) memcpy(data, t->data, t->used);
    *out = (Gizlang_OwnedSlice){(uint64_t)(uintptr_t)data, (int64_t)t->used};
}
void gizlang_machine_cpu(int32_t *status, Gizlang_Context *ctx, Gizlang_OwnedSlice *out) {
    pthread_once(&read_once, read_facts); give(status, ctx, out, &cpu);
}
void gizlang_machine_topology(int32_t *status, Gizlang_Context *ctx, Gizlang_OwnedSlice *out) {
    pthread_once(&read_once, read_facts); give(status, ctx, out, &topology);
}
/* The CPUs this process may run on: its affinity on Linux, the online CPUs on macOS, the active CPUs of every group on
 * Windows. At least 1. */
int64_t gizlang_machine_cpus(void) {
    int64_t n = 0;
#if defined(__linux__)
    cpu_set_t set; CPU_ZERO(&set);
    if (sched_getaffinity(0, sizeof set, &set) == 0) n = CPU_COUNT(&set);
    else n = sysconf(_SC_NPROCESSORS_ONLN);
#elif defined(_WIN32)
    n = (int64_t)GetActiveProcessorCount(ALL_PROCESSOR_GROUPS);
#else
    n = sysconf(_SC_NPROCESSORS_ONLN);
#endif
    return n < 1 ? 1 : n;
}
#if defined(__x86_64__)
/* AMX tiles: CPUID.7.0 EDX bit 24 at level 4, and the OS saving tile state (XCR0 bits 17-18). The one AMX check. */
static int amx_tiles(void) {
    if (gizlang_cpu_level() < 4 || !gizlang_cpu_has(GIZLANG_CPU_AMXTILE)) return 0;
    unsigned lo, hi; __asm__("xgetbv" : "=a"(lo), "=d"(hi) : "c"(0));
    return (lo & (3u << 17)) == (3u << 17);
}
#endif
int64_t gizlang_machine_integer_features(void) {
#if defined(__x86_64__)
    const int level = gizlang_cpu_level();
    int64_t found = 0;
    if (level >= 3 && gizlang_cpu_has(GIZLANG_CPU_AVX2)) {
        found |= 1;
        if (gizlang_cpu_has(GIZLANG_CPU_AVXVNNI)) found |= 2;
    }
    if (level >= 4) {
        if (gizlang_cpu_has(GIZLANG_CPU_AVX512VNNI)) found |= 4;
        if (amx_tiles() && gizlang_cpu_has(GIZLANG_CPU_AMXINT8)) found |= 8;
    }
    return found;
#elif defined(__aarch64__) && defined(__linux__)
    return (getauxval(AT_HWCAP) & (1UL << 20)) ? 16 : 0;
#elif defined(__aarch64__) && defined(__APPLE__)
    return 16;
#else
    return 0;
#endif
}
static void cpu_text(Text *t0) {
    Text t = {0};
#if defined(__x86_64__)
    word(&t, "x86-64");
    const int32_t level = gizlang_cpu_level();
#define X86(feature, name, at) if (level >= (at) && gizlang_cpu_has(GIZLANG_CPU_##feature)) word(&t, name)
    X86(SSE42, "sse4.2", 2); X86(POPCNT, "popcnt", 2); X86(AES, "aes", 2); X86(PCLMUL, "pclmul", 2); X86(GFNI, "gfni", 2);
    X86(AVX, "avx", 3); X86(AVX2, "avx2", 3); X86(FMA, "fma", 3); X86(F16C, "f16c", 3); X86(BMI2, "bmi2", 3);
    X86(VPCLMULQDQ, "vpclmulqdq", 3);
    X86(AVXVNNI, "avxvnni", 3);
    X86(AVX512F, "avx512f", 4); X86(AVX512BW, "avx512bw", 4); X86(AVX512DQ, "avx512dq", 4); X86(AVX512VL, "avx512vl", 4);
    X86(AVX512CD, "avx512cd", 4); X86(AVX512VNNI, "avx512vnni", 4); X86(AVX512BF16, "avx512bf16", 4);
    X86(AVX512FP16, "avx512fp16", 4); X86(AVX512VBMI, "avx512vbmi", 4); X86(AVX512VBMI2, "avx512vbmi2", 4);
    X86(AVX512IFMA, "avx512ifma", 4); X86(AVX512BITALG, "avx512bitalg", 4); X86(AVX512VPOPCNTDQ, "avx512vpopcntdq", 4);
    X86(AVX512VP2INTERSECT, "avx512vp2intersect", 4);
#undef X86
    if (amx_tiles()) {
        word(&t, "amx-tile");
        if (gizlang_cpu_has(GIZLANG_CPU_AMXBF16)) word(&t, "amx-bf16");
        if (gizlang_machine_integer_features() & 8) word(&t, "amx-int8");
    }
#elif defined(__aarch64__)
    word(&t, "aarch64"); word(&t, "neon");
#if defined(__linux__)
    unsigned long caps = getauxval(AT_HWCAP), caps2 = getauxval(AT_HWCAP2);
    if (caps & (1UL << 22)) word(&t, "sve");
    if (gizlang_machine_integer_features() & 16) word(&t, "dotprod");
    if (caps & (1UL << 9)) word(&t, "fullfp16");
    if (caps & (1UL << 7)) word(&t, "crc");
    if (gizlang_machine_crypto(NULL, NULL)) word(&t, "aes");
    if (caps2 & (1UL << 1)) word(&t, "sve2");
    if (caps2 & (1UL << 14)) word(&t, "bf16");
    if (caps2 & (1UL << 23)) word(&t, "sme");
#elif defined(__APPLE__)
    word(&t, "dotprod"); word(&t, "fullfp16"); word(&t, "crc"); word(&t, "aes");
#endif
#else
    word(&t, "generic");
#endif
    *t0 = t;
}

/* The x86-64 level code runs at (runtime/levels.c): 4, 3 or 2; 0 on another architecture. */
int64_t gizlang_machine_level(int32_t *status, Gizlang_Context *ctx) {
    (void)status; (void)ctx;
#if defined(__x86_64__)
    return gizlang_cpu_level();
#else
    return 0;
#endif
}

#if defined(__linux__)
/* The first line of PATH without its newline into OUT, or "". */
static void first_line(const char *path, char *out, size_t room) {
    out[0] = 0;
    FILE *file = fopen(path, "r");
    if (!file) return;
    if (fgets(out, (int)room, file)) out[strcspn(out, "\n")] = 0;
    fclose(file);
}
/* "32K", "1024K", "32M" as bytes. */
static long long size_of(const char *text) {
    char *end; long long n = strtoll(text, &end, 10);
    if (*end == 'K') n <<= 10; else if (*end == 'M') n <<= 20; else if (*end == 'G') n <<= 30;
    return n;
}
static int numbered(const struct dirent *entry, const char *prefix) {
    size_t n = strlen(prefix);
    return strncmp(entry->d_name, prefix, n) == 0 && entry->d_name[n] >= '0' && entry->d_name[n] <= '9';
}
#endif

static void topology_text(Text *t0) {
    Text t = {0};
    char line[4096], path[512];
#if defined(__linux__)
    cpu_set_t set; CPU_ZERO(&set);
    if (sched_getaffinity(0, sizeof set, &set) == 0) {
        unsigned char on[CPU_SETSIZE];
        for (int cpu = 0; cpu < CPU_SETSIZE; cpu++) on[cpu] = CPU_ISSET(cpu, &set) != 0;
        cpu_list(&t, "cpus ", on, CPU_SETSIZE, "\n");
    }
    /* Each cache instance once: the lines of every CPU's caches, kept when their text is new. */
    Text seen = {0};
    DIR *cpus = opendir("/sys/devices/system/cpu");
    if (cpus) {
        for (struct dirent *cpu = readdir(cpus); cpu; cpu = readdir(cpus)) {
            if (!numbered(cpu, "cpu")) continue;
            for (int index = 0; index < 8; index++) {
                char level[32], type[32], size[32], shared[2048];
                snprintf(path, sizeof path, "/sys/devices/system/cpu/%s/cache/index%d/level", cpu->d_name, index);
                first_line(path, level, sizeof level); if (!level[0]) break;
                snprintf(path, sizeof path, "/sys/devices/system/cpu/%s/cache/index%d/type", cpu->d_name, index);
                first_line(path, type, sizeof type);
                if (strcmp(type, "Instruction") == 0) continue;
                snprintf(path, sizeof path, "/sys/devices/system/cpu/%s/cache/index%d/size", cpu->d_name, index);
                first_line(path, size, sizeof size);
                snprintf(path, sizeof path, "/sys/devices/system/cpu/%s/cache/index%d/shared_cpu_list", cpu->d_name, index);
                first_line(path, shared, sizeof shared);
                int n = snprintf(line, sizeof line, "cache %s %lld %s\n", level, size_of(size), shared);
                if (n <= 0 || n >= (int)sizeof line) continue;
                if (seen.data && strstr(seen.data, line)) continue;
                add(&seen, line, (size_t)n); add(&t, line, (size_t)n);
            }
        }
        closedir(cpus);
    }
    free(seen.data);
    DIR *nodes = opendir("/sys/devices/system/node");
    if (nodes) {
        for (struct dirent *node = readdir(nodes); node; node = readdir(nodes)) {
            if (!numbered(node, "node")) continue;
            char list[2048]; long long kb = 0;
            snprintf(path, sizeof path, "/sys/devices/system/node/%s/cpulist", node->d_name);
            first_line(path, list, sizeof list);
            snprintf(path, sizeof path, "/sys/devices/system/node/%s/meminfo", node->d_name);
            FILE *file = fopen(path, "r");
            if (file) {
                while (fgets(line, sizeof line, file)) { char *at = strstr(line, "MemTotal:"); if (at) { kb = strtoll(at + 9, NULL, 10); break; } }
                fclose(file);
            }
            int n = snprintf(line, sizeof line, "node %lld %s\n", kb * 1024, list);
            if (n > 0 && n < (int)sizeof line) add(&t, line, (size_t)n);
        }
        closedir(nodes);
    }
#elif defined(__APPLE__)
    int count = 0; size_t length = sizeof count;
    if (sysctlbyname("hw.logicalcpu", &count, &length, NULL, 0) == 0 && count > 0) {
        int n = snprintf(line, sizeof line, "cpus 0-%d\n", count - 1); add(&t, line, (size_t)n);
        /* The caches of the performance cores, as if every CPU shared them: a share is then a lower bound. */
        const char *names[] = {"hw.perflevel0.l1dcachesize", "hw.perflevel0.l2cachesize", "hw.l3cachesize"};
        for (int at = 0; at < 3; at++) {
            long long bytes = 0; length = sizeof bytes;
            if (sysctlbyname(names[at], &bytes, &length, NULL, 0) != 0 || bytes <= 0) continue;
            n = snprintf(line, sizeof line, "cache %d %lld 0-%d\n", at + 1, bytes, count - 1); add(&t, line, (size_t)n);
        }
    }
#elif defined(_WIN32)
    enum { MOST = 1024 };
    int first[64] = {0}, groups = (int)GetActiveProcessorGroupCount(), total = 0;
    if (groups > 64) groups = 64;
    for (int g = 0; g < groups; g++) { first[g] = total; total += (int)GetActiveProcessorCount((WORD)g); }
    if (total > MOST) total = MOST;
    static unsigned char on[MOST];
    /* The process's CPUs: its affinity mask in its one group, or every CPU of the groups it spans (Windows 11 runs a
     * process on all groups). */
    USHORT spans[64], spanned = 64; DWORD_PTR mask = 0, system = 0;
    memset(on, 0, sizeof on);
    if (GetProcessGroupAffinity(GetCurrentProcess(), &spanned, spans) && spanned == 1
        && GetProcessAffinityMask(GetCurrentProcess(), &mask, &system)) {
        for (int bit = 0; bit < 64; bit++) if ((mask >> bit) & 1 && first[spans[0]] + bit < total) on[first[spans[0]] + bit] = 1;
    } else {
        for (int cpu = 0; cpu < total; cpu++) on[cpu] = 1;
    }
    cpu_list(&t, "cpus ", on, total, "\n");
    DWORD bytes = 0; GetLogicalProcessorInformationEx(RelationAll, NULL, &bytes);
    char *all = bytes ? malloc(bytes) : NULL;
    if (all && GetLogicalProcessorInformationEx(RelationAll, (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)all, &bytes)) {
        for (DWORD at = 0; at < bytes;) {
            PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX item = (PSYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX)(all + at);
            const GROUP_AFFINITY *group = NULL; int n = 0;
            if (item->Relationship == RelationCache && item->Cache.Type != CacheInstruction) {
                group = &item->Cache.GroupMask; n = snprintf(line, sizeof line, "cache %d %lu ", item->Cache.Level, (unsigned long)item->Cache.CacheSize);
            }
            if (item->Relationship == RelationNumaNode) {
                /* Windows tells a node's available bytes, not its size. */
                ULONGLONG available = 0; GetNumaAvailableMemoryNodeEx((USHORT)item->NumaNode.NodeNumber, &available);
                group = &item->NumaNode.GroupMask; n = snprintf(line, sizeof line, "node %llu ", (unsigned long long)available);
            }
            if (group && n > 0 && group->Group < groups) {
                memset(on, 0, sizeof on);
                for (int bit = 0; bit < 64; bit++) if ((group->Mask >> bit) & 1 && first[group->Group] + bit < total) on[first[group->Group] + bit] = 1;
                add(&t, line, (size_t)n); cpu_list(&t, "", on, total, "\n");
            }
            at += item->Size;
        }
    }
    free(all);
#endif
    (void)path; (void)line;
    *t0 = t;
}

/* Whether the CPU has the AES round and the 64-bit carry-less product (the builtins aes_round and clmul,
 * tools/cli/machine.giz): AES-NI and PCLMULQDQ, or ARMv8 AES with PMULL. */
int64_t gizlang_machine_crypto(int32_t *status, Gizlang_Context *ctx) {
    (void)status; (void)ctx;
#if defined(__x86_64__)
    return gizlang_cpu_has(GIZLANG_CPU_AES) && gizlang_cpu_has(GIZLANG_CPU_PCLMUL);
#elif defined(__aarch64__) && defined(__linux__)
    return (getauxval(AT_HWCAP) & 24) == 24; /* HWCAP_AES (1 << 3) and HWCAP_PMULL (1 << 4) */
#elif defined(__aarch64__) && defined(__APPLE__)
    return 1;
#else
    return 0;
#endif
}
