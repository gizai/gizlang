// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0
#include "pin.h"
#include <pthread.h>
#include <sched.h>

/* The CPU the thread is pinned to: the first this process may use (a build slot's set need not hold CPU 0). */
static int chosen = -1;
static void *body(void *out) {
    cpu_set_t s; CPU_ZERO(&s);
    sched_getaffinity(0, sizeof s, &s);
    *(int *)out = CPU_COUNT(&s) == 1 && CPU_ISSET(chosen, &s);
    return 0;
}

int pinned_by_attribute(void) {
    pthread_attr_t a; pthread_attr_init(&a);
    cpu_set_t own; CPU_ZERO(&own);
    if (sched_getaffinity(0, sizeof own, &own)) return -3;
    for (int cpu = 0; cpu < CPU_SETSIZE && chosen < 0; cpu++) { if (CPU_ISSET(cpu, &own)) chosen = cpu; }
    cpu_set_t s; CPU_ZERO(&s); CPU_SET(chosen, &s);
    if (pthread_attr_setaffinity_np(&a, sizeof s, &s)) return -1;
    int pinned = 0; pthread_t t;
    if (pthread_create(&t, &a, body, &pinned)) return -2;
    pthread_attr_destroy(&a);
    pthread_join(t, 0);
    return pinned;
}
