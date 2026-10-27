// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#ifndef GIZLANG_RESOURCES_V1_H
#define GIZLANG_RESOURCES_V1_H
#include <stdint.h>
#ifdef __cplusplus
extern "C" {
#endif
typedef struct Gizlang_Resources Gizlang_Resources;
typedef uint64_t Gizlang_Resource;
typedef struct {uint64_t identity;void *value;} Gizlang_Borrow;
typedef int32_t (*Gizlang_ResourceRelease)(void *value);
enum { GIZLANG_RESOURCE_ARGUMENT=-40101, GIZLANG_RESOURCE_THREAD=-40102,
       GIZLANG_RESOURCE_STALE=-40103, GIZLANG_RESOURCE_BUSY=-40104,
       GIZLANG_RESOURCE_LIMIT=-40105, GIZLANG_RESOURCE_KIND=-40106,
       GIZLANG_RESOURCE_WORLD=-40107, GIZLANG_RESOURCE_CLOSING=-40108 };
/* No scheduler or per-language GC is created here. The common SDK owns one
 * table on its I/O owner thread. Raw values stay inside trusted native adapters. */
/* The most entries a table can have. */
#define GIZLANG_RESOURCES_MOST 16777216u
Gizlang_Resources *gizlang_resources_create(uint32_t resources,uint32_t borrows);
int32_t gizlang_resources_destroy(Gizlang_Resources *); /* busy with borrows */
int32_t gizlang_resource_add(Gizlang_Resources *,void *,uint32_t kind,uint64_t world,
                           Gizlang_ResourceRelease,Gizlang_Resource *);
int32_t gizlang_resource_borrow(Gizlang_Resources *,Gizlang_Resource,uint32_t kind,
                              uint64_t world,uint32_t exclusive,Gizlang_Borrow *);
int32_t gizlang_resource_return(Gizlang_Resources *,Gizlang_Borrow *);
/* A close request forbids new borrows. Existing leases defer destruction;
 * BUSY records that deferral. The last return reports any destructor error.
 * A destructor is called once even on error; the resource is then invalid. */
int32_t gizlang_resource_close(Gizlang_Resources *,Gizlang_Resource);
/* Move changes the generation and World only when no live borrow exists. */
int32_t gizlang_resource_move(Gizlang_Resources *,Gizlang_Resource,uint64_t world,Gizlang_Resource *);
#ifdef __cplusplus
}
#endif
#endif
