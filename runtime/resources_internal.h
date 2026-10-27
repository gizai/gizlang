// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_RESOURCES_INTERNAL_V1_H
#define GIZLANG_RESOURCES_INTERNAL_V1_H
#include "resources.h"
/* Nonmutating teardown checks shared with the native SDK. A World with live
 * resources cannot release its service storage. Heap objects are not
 * resources: the heap owns their handles (heap.c). */
int32_t gizlang_resources_can_destroy(Gizlang_Resources *);
int32_t gizlang_resources_world_idle(Gizlang_Resources *,uint64_t world);
int32_t gizlang_resource_close_world(Gizlang_Resources *,Gizlang_Resource,uint64_t world);
#endif
