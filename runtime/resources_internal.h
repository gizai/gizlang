// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_RESOURCES_INTERNAL_V1_H
#define VOK_RESOURCES_INTERNAL_V1_H
#include "resources.h"
/* Nonmutating teardown checks shared with the native SDK. A World with live
 * resources cannot release its service storage. Heap objects are not
 * resources: the heap owns their handles (heap.c). */
int32_t vok_resources_can_destroy(Vok_Resources *);
int32_t vok_resources_world_idle(Vok_Resources *,uint64_t world);
int32_t vok_resource_close_world(Vok_Resources *,Vok_Resource,uint64_t world);
#endif
