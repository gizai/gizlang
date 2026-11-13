// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0
#include "pin.h"
#include <pthread.h>
#include <sched.h>

static void *body(void *out) {
    cpu_set_t s; CPU_ZERO(&s);
    sched_getaffinity(0, sizeof s, &s);
    *(int *)out = CPU_COUNT(&s) == 1 && CPU_ISSET(0, &s);
    return 0;
}

int pinned_by_attribute(void) {
    pthread_attr_t a; pthread_attr_init(&a);
    cpu_set_t s; CPU_ZERO(&s); CPU_SET(0, &s);
    if (pthread_attr_setaffinity_np(&a, sizeof s, &s)) return -1;
    int pinned = 0; pthread_t t;
    if (pthread_create(&t, &a, body, &pinned)) return -2;
    pthread_attr_destroy(&a);
    pthread_join(t, 0);
    return pinned;
}
