// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef VOK_RESOURCES_V1_H
#define VOK_RESOURCES_V1_H
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Vok_Resources Vok_Resources;
typedef uint64_t Vok_Resource;
typedef struct {uint64_t identity;void *value;} Vok_Borrow;
typedef int32_t (*Vok_ResourceRelease)(void *value);
enum { VOK_RESOURCE_ARGUMENT=-40101, VOK_RESOURCE_THREAD=-40102,
       VOK_RESOURCE_STALE=-40103, VOK_RESOURCE_BUSY=-40104,
       VOK_RESOURCE_LIMIT=-40105, VOK_RESOURCE_KIND=-40106,
       VOK_RESOURCE_WORLD=-40107, VOK_RESOURCE_CLOSING=-40108 };
/* No scheduler or per-language GC is created here. The common SDK owns one
 * table on its I/O owner thread. Raw values stay inside trusted native adapters. */
/* The most entries a table can have. */
#define VOK_RESOURCES_MOST 16777216u
Vok_Resources *vok_resources_create(uint32_t resources,uint32_t borrows);
int32_t vok_resources_destroy(Vok_Resources *); /* busy with borrows */
int32_t vok_resource_add(Vok_Resources *,void *,uint32_t kind,uint64_t world,
                           Vok_ResourceRelease,Vok_Resource *);
int32_t vok_resource_borrow(Vok_Resources *,Vok_Resource,uint32_t kind,
                              uint64_t world,uint32_t exclusive,Vok_Borrow *);
int32_t vok_resource_return(Vok_Resources *,Vok_Borrow *);
/* A close request forbids new borrows. Existing leases defer destruction;
 * BUSY records that deferral. The last return reports any destructor error.
 * A destructor is called once even on error; the resource is then invalid. */
int32_t vok_resource_close(Vok_Resources *,Vok_Resource);
/* Move changes the generation and World only when no live borrow exists. */
int32_t vok_resource_move(Vok_Resources *,Vok_Resource,uint64_t world,Vok_Resource *);
#ifdef __cplusplus
}
#endif
#endif
