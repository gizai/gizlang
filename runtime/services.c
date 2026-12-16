// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

#define _POSIX_C_SOURCE 200809L
#include "services.h"
#include "memory.h"
#include "resources_internal.h"
#include <uv.h>
#include <stdlib.h>
#include <string.h>
#include <limits.h>

struct Gizlang_Services {
    const void *owner;
    Gizlang_Resources *resources;
    Gizlang_IO *io;
    Gizlang_WorldServices *worlds;
    Gizlang_ServiceCall *calls;
    Gizlang_ServiceLimits limits;
    uint32_t world_count,closing;
};
struct Gizlang_WorldServices {
    Gizlang_Services *services;
    Gizlang_WorldServices *previous,*next;
    Gizlang_Heap *heap;
    uint64_t epoch,references,active_calls,pending;
};
/* Generated code links its root frame onto ctx->world_services->heap->roots itself (compiler/managed.giz
 * enterManaged), at these offsets. */
GIZLANG_ABI_ASSERT(offsetof(Gizlang_Context,world_services)==40,"generated root push: context World offset");
GIZLANG_ABI_ASSERT(offsetof(Gizlang_WorldServices,heap)==24,"generated root push: World heap offset");
static int32_t owner(Gizlang_Services *services){
    if(!services)return GIZLANG_SERVICES_ARGUMENT;
    if(services->owner!=gizlang_thread())return GIZLANG_SERVICES_THREAD;
    return services->closing?GIZLANG_SERVICES_BUSY:0;
}
static int32_t world_owner(Gizlang_WorldServices *world){
    return world?owner(world->services):GIZLANG_SERVICES_ARGUMENT;
}
Gizlang_Services *gizlang_services_create(Gizlang_ServiceLimits limits){
    if(!limits.worlds||limits.worlds>1000000||!limits.pending)return NULL;
    Gizlang_Services *services=calloc(1,sizeof(*services));if(!services)return NULL;
    services->resources=gizlang_resources_create(limits.resources,limits.borrows);
    if(!services->resources){free(services);return NULL;}
    services->io=gizlang_io_create(limits.pending);
    if(!services->io){gizlang_resources_destroy(services->resources);free(services);return NULL;}
    services->owner=gizlang_thread();services->limits=limits;return services;
}
Gizlang_Services *gizlang_services_create_with_limits(const Gizlang_ServiceLimits *limits){
    return limits?gizlang_services_create(*limits):NULL;
}
int32_t gizlang_services_destroy(Gizlang_Services **pointer){
    if(!pointer)return GIZLANG_SERVICES_ARGUMENT;
    Gizlang_Services *services=*pointer;int32_t error=owner(services);if(error)return error;
    if(services->world_count||services->calls)return GIZLANG_SERVICES_BUSY;
    /* Check both owners before mutating either. No callback can interleave on
     * this thread; ordinary destructors run only after IO has been destroyed. */
    error=gizlang_resources_can_destroy(services->resources);if(error)return error;
    error=gizlang_io_can_destroy(services->io);if(error)return error;
    services->closing=1;
    error=gizlang_io_destroy(services->io);if(error){services->closing=0;return error;}
    error=gizlang_resources_destroy(services->resources);free(services);*pointer=NULL;return error;
}
int32_t gizlang_services_run(Gizlang_Services *services,int32_t wait){
    int32_t error=owner(services);if(error)return error;
    return gizlang_io_run(services->io,wait);
}
uint64_t gizlang_services_io_pending(Gizlang_Services *services,int standing){
    return owner(services)?0:gizlang_io_pending(services->io,standing);
}
int32_t gizlang_world_services_create(Gizlang_Services *services,uint64_t epoch,Gizlang_WorldServices **output){
    if(output)*output=NULL;int32_t error=owner(services);if(error)return error;
    if(!output||!epoch)return GIZLANG_SERVICES_ARGUMENT;
    if(services->world_count>=services->limits.worlds)return GIZLANG_SERVICES_LIMIT;
    for(Gizlang_WorldServices *world=services->worlds;world;world=world->next)
        if(world->epoch==epoch)return GIZLANG_SERVICES_WORLD;
    Gizlang_WorldServices *world=calloc(1,sizeof(*world));if(!world)return GIZLANG_SERVICES_MEMORY;
    world->heap=gizlang_heap_create();
    if(!world->heap){free(world);return GIZLANG_SERVICES_MEMORY;}
    world->services=services;world->epoch=epoch;world->references=1;
    world->next=services->worlds;if(world->next)world->next->previous=world;
    services->worlds=world;services->world_count++;*output=world;return 0;
}
int32_t gizlang_world_services_retain(Gizlang_WorldServices *world){
    int32_t error=world_owner(world);if(error)return error;
    if(world->references==UINT64_MAX)return GIZLANG_SERVICES_LIMIT;
    world->references++;return 0;
}
int32_t gizlang_world_services_barrier(Gizlang_WorldServices *world,Gizlang_ServiceBarrier *output){
    if(output)memset(output,0,sizeof(*output));int32_t error=world_owner(world);if(error)return error;
    if(!output)return GIZLANG_SERVICES_ARGUMENT;
    output->world=world->epoch;output->active_calls=world->active_calls;output->pending=world->pending;
    output->live_objects=gizlang_heap_live_objects(world->heap);output->live_bytes=gizlang_heap_live_bytes(world->heap);
    if(world->active_calls)output->blockers|=GIZLANG_BARRIER_CALL;
    if(world->pending)output->blockers|=GIZLANG_BARRIER_IO;
    error=gizlang_heap_can_destroy(world->heap);
    if(error==GIZLANG_HEAP_BUSY)output->blockers|=GIZLANG_BARRIER_HEAP_LEASE;else if(error)return error;
    error=gizlang_resources_world_idle(world->services->resources,world->epoch);
    if(error==GIZLANG_RESOURCE_BUSY)output->blockers|=GIZLANG_BARRIER_RESOURCE;else if(error)return error;
    return 0;
}
int32_t gizlang_world_services_release(Gizlang_WorldServices **pointer){
    if(!pointer)return GIZLANG_SERVICES_ARGUMENT;
    Gizlang_WorldServices *world=*pointer;int32_t error=world_owner(world);if(error)return error;
    if(world->references>1){world->references--;*pointer=NULL;return 0;}
    Gizlang_ServiceBarrier barrier;error=gizlang_world_services_barrier(world,&barrier);if(error)return error;
    if(barrier.blockers)return GIZLANG_SERVICES_BUSY;
    error=gizlang_heap_destroy(world->heap);if(error)return error;
    Gizlang_Services *services=world->services;
    if(world->previous)world->previous->next=world->next;else services->worlds=world->next;
    if(world->next)world->next->previous=world->previous;
    services->world_count--;free(world);*pointer=NULL;return 0;
}
Gizlang_Heap *gizlang_world_services_heap(Gizlang_WorldServices *world){
    return world_owner(world)?NULL:world->heap;
}
Gizlang_WorldServices *gizlang_services_context(Gizlang_Context *context){
    if(!context||!context->world_services)return NULL;
    Gizlang_WorldServices *world=context->world_services;
    if(world_owner(world)||!world->active_calls)return NULL;
    /* Exact active activation, not merely another call in the same World.
     * Generated functions reuse this context; native host reentrancy may have
     * an older active context below the current top service call. */
    for(Gizlang_ServiceCall *call=world->services->calls;call;call=call->previous)
        if(&call->context==context&&call->world==world)return world;
    return NULL;
}
/* The innermost service call this thread entered: set by enter, taken back by leave. A call of this thread passed
 * the owner check when it entered, and its World cannot close while it is active. */
static GIZLANG_TLS Gizlang_ServiceCall *innermost;
Gizlang_Heap *gizlang_services_heap(Gizlang_Context *context){
    /* Each generated call asks this, for its root push and pop: the innermost call first, one thread-local read,
     * and no owner check or walk of the calls (JS call cost, 2026-10-15). A miss (native reentrancy) walks. */
    Gizlang_ServiceCall *call=innermost;
    if(call&&context==&call->context)return call->world->heap;
    Gizlang_WorldServices *world=gizlang_services_context(context);return world?world->heap:NULL;
}
int32_t gizlang_services_enter(Gizlang_WorldServices *world,Gizlang_ServiceCall *call,
                             const Gizlang_HeapValueRoot *values,uint32_t count){
    int32_t error=world_owner(world);if(error)return error;
    if(!call||call->world)return GIZLANG_SERVICES_ARGUMENT;
    error=gizlang_heap_push_value_roots(world->heap,&call->roots,values,count);if(error)return error;
    call->context=gizlang_context();call->context.world_services=world;
    call->world=world;call->previous=world->services->calls;
    world->services->calls=call;world->active_calls++;innermost=call;return 0;
}
int32_t gizlang_services_leave(Gizlang_ServiceCall *call){
    if(!call)return GIZLANG_SERVICES_ARGUMENT;Gizlang_WorldServices *world=call->world;
    int32_t error=world_owner(world);if(error)return error;
    if(world->services->calls!=call)return GIZLANG_SERVICES_BUSY;
    error=gizlang_heap_pop_roots(&call->roots);if(error)return error;
    world->services->calls=call->previous;world->active_calls--;
    if(innermost==call)innermost=call->previous;
    memset(call,0,sizeof(*call));return 0;
}
typedef struct {Gizlang_WorldServices *world;Gizlang_IOCallback callback;void *user;} Completion;
static Completion *completion(Gizlang_WorldServices *world,Gizlang_IOCallback callback,void *user){
    Completion *state=gizlang_block_alloc(sizeof(*state));if(state)*state=(Completion){world,callback,user};return state;
}
static void completed(void *user,Gizlang_IOResult result){
    Completion *state=user;Gizlang_WorldServices *world=state->world;
    /* Pin code/storage through the user callback, including inline reentrancy
     * of cancellation and new submissions. Cancel request is not completion. */
    state->callback(state->user,result);world->pending--;gizlang_block_free(state,sizeof(*state));
}
int32_t gizlang_services_signal_open(Gizlang_WorldServices *world,int standing,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return GIZLANG_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY;
    world->pending++;
    error=gizlang_io_signal_open(world->services->io,world->epoch,standing,completed,state,output);
    if(error){world->pending--;gizlang_block_free(state,sizeof(*state));}return error;
}
int32_t gizlang_services_timer(Gizlang_WorldServices *world,uint64_t delay,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return GIZLANG_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY;
    world->pending++;
    error=gizlang_io_timer(world->services->io,delay,world->epoch,completed,state,output);
    if(error){world->pending--;gizlang_block_free(state,sizeof(*state));}return error;
}
int32_t gizlang_services_fs_grant(Gizlang_WorldServices *world,int32_t fd,uint32_t permissions,Gizlang_FSCap *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_grant(world->services->resources,fd,permissions,world->epoch,output);
}
int32_t gizlang_services_fs_attenuate(Gizlang_WorldServices *world,Gizlang_FSCap cap,uint32_t permissions,Gizlang_FSCap *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_attenuate(world->services->resources,cap,world->epoch,permissions,output);
}
int32_t gizlang_services_fs_open(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,uint32_t permissions,Gizlang_File *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_open(world->services->resources,cap,world->epoch,path,length,permissions,output);
}
int32_t gizlang_services_fs_open_path(Gizlang_WorldServices *world,const char *path,uint32_t length,uint32_t permissions,Gizlang_File *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_open_path(world->services->resources,world->epoch,path,length,permissions,output);
}
int32_t gizlang_services_fs_remove(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_remove(world->services->resources,cap,world->epoch,path,length);
}
int32_t gizlang_services_fs_touch(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_touch(world->services->resources,cap,world->epoch,path,length);
}
int32_t gizlang_services_fs_make(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_make(world->services->resources,cap,world->epoch,path,length);
}
int32_t gizlang_services_fs_read_link(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,char target[GIZLANG_FS_PATH_CAPACITY],uint32_t *size){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_read_link(world->services->resources,cap,world->epoch,path,length,target,size);
}
int32_t gizlang_services_fs_make_link(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,const char *target,uint32_t size){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_make_link(world->services->resources,cap,world->epoch,path,length,target,size);
}
int32_t gizlang_services_fs_attribute(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,const char *name,uint32_t size,
                                      char value[GIZLANG_FS_ATTRIBUTE_CAPACITY],uint32_t *read){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_attribute(world->services->resources,cap,world->epoch,path,length,name,size,value,read);
}
int32_t gizlang_services_fs_set_attribute(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,const char *name,uint32_t size,
                                          const char *value,uint32_t bytes){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_set_attribute(world->services->resources,cap,world->epoch,path,length,name,size,value,bytes);
}
int32_t gizlang_services_fs_watch(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,int *fd){
    *fd=-1;int32_t error=world_owner(world);if(error)return error;return gizlang_fs_watch(world->services->resources,cap,world->epoch,path,length,fd);
}
int32_t gizlang_services_fs_watch_add(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,int into,int *wd){
    *wd=-1;int32_t error=world_owner(world);if(error)return error;return gizlang_fs_watch_add(world->services->resources,cap,world->epoch,path,length,into,wd);
}
int32_t gizlang_services_fs_clone_file(Gizlang_WorldServices *world,Gizlang_FSCap cap,Gizlang_FSCap target,const char *from,uint32_t length,const char *to,uint32_t size,uint32_t immutable,Gizlang_FSOffload offload,void *offload_state){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_clone_file(world->services->resources,cap,target,world->epoch,from,length,to,size,immutable,offload,offload_state);
}
int32_t gizlang_services_fs_info(Gizlang_WorldServices *world,Gizlang_File file,uint64_t *size,int64_t *modified){
    *size=0;*modified=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_info(world->services->resources,file,world->epoch,size,modified);
}
int32_t gizlang_services_fs_lock(Gizlang_WorldServices *world,Gizlang_File file,int32_t *taken){
    *taken=0;int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_file_lock(world->services->resources,file,world->epoch,taken);
}
int32_t gizlang_services_fs_entries(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,Gizlang_Resource *out){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_entries(world->services->resources,cap,world->epoch,path,length,out);
}
int32_t gizlang_services_fs_entries_read(Gizlang_WorldServices *world,Gizlang_Resource entries,uint32_t limit,char **names,size_t *size){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_entries_read(world->services->resources,entries,world->epoch,limit,names,size);
}
int32_t gizlang_services_fs_path_info(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,int64_t out[4]){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_path_info(world->services->resources,cap,world->epoch,path,length,out);
}
int32_t gizlang_services_fs_file_info(Gizlang_WorldServices *world,Gizlang_File file,int64_t out[4]){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_file_info(world->services->resources,file,world->epoch,out);
}
int32_t gizlang_services_fs_set_mode(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,uint32_t mode){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_set_mode(world->services->resources,cap,world->epoch,path,length,mode);
}
int32_t gizlang_services_fs_rename(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *from,uint32_t from_length,const char *to,uint32_t to_length){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_rename(world->services->resources,cap,world->epoch,from,from_length,to,to_length);
}
int32_t gizlang_services_fs_rename_to(Gizlang_WorldServices *world,Gizlang_FSCap cap,Gizlang_FSCap destination,const char *from,uint32_t from_length,const char *to,uint32_t to_length,uint32_t no_replace){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_rename_to(world->services->resources,cap,destination,world->epoch,from,from_length,to,to_length,no_replace);
}
int32_t gizlang_services_fs_file_mode(Gizlang_WorldServices *world,Gizlang_File file,uint32_t mode){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_file_mode(world->services->resources,file,world->epoch,mode);
}
int32_t gizlang_services_fs_file_touch(Gizlang_WorldServices *world,Gizlang_File file){
    int32_t error=world_owner(world);if(error)return error;return gizlang_fs_file_touch(world->services->resources,file,world->epoch);
}
int32_t gizlang_services_fs_sub(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *path,uint32_t length,Gizlang_FSCap *output){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_sub(world->services->resources,cap,world->epoch,path,length,output);
}
int32_t gizlang_services_fs_control(Gizlang_WorldServices *world,Gizlang_Resource resource,uint32_t directory,uint32_t kind,int64_t length,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return GIZLANG_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY;
    world->pending++;
    error=gizlang_fs_control(world->services->resources,world->services->io,resource,world->epoch,directory,kind,length,completed,state,output);
    if(error){world->pending--;gizlang_block_free(state,sizeof(*state));}return error;
}
static int32_t file_submit(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,
                          uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output,uint32_t write){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return GIZLANG_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY;
    world->pending++;
    if(write)error=gizlang_fs_write(world->services->resources,world->services->io,file,world->epoch,buffer,start,size,offset,completed,state,output);
    else error=gizlang_fs_read(world->services->resources,world->services->io,file,world->epoch,buffer,start,size,offset,completed,state,output);
    if(error){world->pending--;gizlang_block_free(state,sizeof(*state));}return error;
}
int32_t gizlang_services_fs_read(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    return file_submit(world,file,buffer,start,size,offset,callback,user,output,0);
}
int32_t gizlang_services_fs_read_now(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred){
    if(world_owner(world))return GIZLANG_FS_LATER;
    return gizlang_fs_read_now(world->services->resources,file,world->epoch,buffer,start,size,offset,transferred);
}
int32_t gizlang_services_fs_read_many_now(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,const int64_t *parts,int64_t count,uint64_t total){
    if(world_owner(world))return GIZLANG_FS_LATER;
    return gizlang_fs_read_many_now(world->services->resources,file,world->epoch,buffer,parts,count,total);
}
int32_t gizlang_services_fs_write(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    return file_submit(world,file,buffer,start,size,offset,callback,user,output,1);
}
int32_t gizlang_services_fs_write_now(Gizlang_WorldServices *world,Gizlang_File file,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred){
    if(world_owner(world))return GIZLANG_FS_LATER;
    return gizlang_fs_write_now(world->services->resources,file,world->epoch,buffer,start,size,offset,transferred);
}
int32_t gizlang_services_close(Gizlang_WorldServices *world,Gizlang_Resource resource){
    int32_t error=world_owner(world);if(error)return error;
    /* Validate World without borrowing or knowing the concrete resource kind.
     * The table owner performs this close atomically; no forgeable kind adapter. */
    return gizlang_resource_close_world(world->services->resources,resource,world->epoch);
}

/* Every TCP/UDP/DNS completion goes through `completed`, so the World counts it. */
#define WORLD_SUBMIT(call) \
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error; \
    if(!callback||!output)return GIZLANG_SERVICES_ARGUMENT; \
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY; \
    world->pending++;error=(call); \
    if(error){world->pending--;gizlang_block_free(state,sizeof(*state));} \
    return error;
Gizlang_TCP *gizlang_services_tcp_create(Gizlang_WorldServices *world){
    return world_owner(world)?NULL:gizlang_tcp_create(world->services->io,world->epoch);
}
int32_t gizlang_services_tcp_connect(Gizlang_WorldServices *world,Gizlang_TCP *tcp,const char *address,uint16_t port,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_tcp_connect(tcp,address,port,world->epoch,completed,state,output))
}
int32_t gizlang_services_tcp_listen(Gizlang_WorldServices *world,Gizlang_TCP *tcp,const char *address,uint16_t port,int32_t shared,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_listen(tcp,address,port,SOMAXCONN,shared,world->epoch,bound);
}
int32_t gizlang_services_tcp_peer(Gizlang_WorldServices *world,Gizlang_TCP *tcp,char *text,int32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_peer(tcp,world->epoch,text,length);
}
int32_t gizlang_services_tcp_backlog(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int32_t backlog){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_backlog(tcp,backlog,world->epoch);
}
Gizlang_TCP *gizlang_services_unix_create(Gizlang_WorldServices *world){
    return world_owner(world)?NULL:gizlang_unix_create(world->services->io,world->epoch);
}
int32_t gizlang_services_unix_listen(Gizlang_WorldServices *world,Gizlang_TCP *tcp,const char *path){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_unix_listen(tcp,path,world->epoch);
}
int32_t gizlang_services_unix_connect(Gizlang_WorldServices *world,Gizlang_TCP *tcp,const char *path,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_unix_connect(tcp,path,world->epoch,completed,state,output))
}
int32_t gizlang_services_unix_open(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int fd){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_unix_open(tcp,fd,world->epoch);
}
int32_t gizlang_services_unix_descriptor(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int *fd){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_unix_descriptor(tcp,world->epoch,fd);
}
int32_t gizlang_services_tcp_open(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int fd){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_open(tcp,fd,world->epoch);
}
int32_t gizlang_services_tcp_descriptor(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int *fd){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_descriptor(tcp,world->epoch,fd);
}
int32_t gizlang_services_tcp_adopt(Gizlang_WorldServices *world,Gizlang_TCP *tcp,int fd,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_adopt(tcp,fd,world->epoch,bound);
}
int32_t gizlang_services_tcp_accept(Gizlang_WorldServices *world,Gizlang_TCP *tcp,Gizlang_TCP **accepted,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_tcp_accept(tcp,world->epoch,accepted,completed,state,output))
}
int32_t gizlang_services_tcp_read(Gizlang_WorldServices *world,Gizlang_TCP *tcp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_tcp_read(tcp,buffer,start,size,world->epoch,completed,state,output))
}
int32_t gizlang_services_tcp_write(Gizlang_WorldServices *world,Gizlang_TCP *tcp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_tcp_write(tcp,buffer,start,size,world->epoch,completed,state,output))
}
int32_t gizlang_services_tcp_stream(Gizlang_WorldServices *world,Gizlang_TCP *tcp,Gizlang_TCPAllocate allocate,Gizlang_TCPDeliver deliver,void *user){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_stream(tcp,world->epoch,allocate,deliver,user);
}
int64_t gizlang_services_tcp_try_write(Gizlang_WorldServices *world,Gizlang_TCP *tcp,const void *data,uint64_t size){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_try_write(tcp,data,size,world->epoch);
}
int32_t gizlang_services_tcp_shutdown(Gizlang_WorldServices *world,Gizlang_TCP *tcp){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_tcp_shutdown(tcp,world->epoch);
}
int32_t gizlang_services_tcp_close(Gizlang_WorldServices *world,Gizlang_TCP *tcp,Gizlang_IOCallback callback,void *user){
    Gizlang_IOOp *unused=NULL;Gizlang_IOOp **output=&unused;
    WORLD_SUBMIT(gizlang_tcp_close(tcp,world->epoch,completed,state))
}
Gizlang_UDP *gizlang_services_udp_create(Gizlang_WorldServices *world){
    return world_owner(world)?NULL:gizlang_udp_create(world->services->io,world->epoch);
}
int32_t gizlang_services_udp_bind(Gizlang_WorldServices *world,Gizlang_UDP *udp,const char *address,uint16_t port,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_udp_bind(udp,address,port,world->epoch,bound);
}
int64_t gizlang_services_udp_try_send(Gizlang_WorldServices *world,Gizlang_UDP *udp,const char *address,uint16_t port,const void *data,uint64_t size){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_udp_try_send(udp,address,port,data,size,world->epoch);
}
int64_t gizlang_services_udp_try_receive(Gizlang_WorldServices *world,Gizlang_UDP *udp,void *data,uint64_t size,char *sender,int32_t *sender_port){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_udp_try_receive(udp,data,size,sender,sender_port,world->epoch);
}
int64_t gizlang_services_udp_option(Gizlang_WorldServices *world,Gizlang_UDP *udp,int32_t which,int64_t value){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_udp_option(udp,which,value,world->epoch);
}
int32_t gizlang_services_udp_send(Gizlang_WorldServices *world,Gizlang_UDP *udp,const char *address,uint16_t port,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_udp_send(udp,address,port,buffer,start,size,world->epoch,completed,state,output))
}
int32_t gizlang_services_udp_receive(Gizlang_WorldServices *world,Gizlang_UDP *udp,Gizlang_Buffer *buffer,uint64_t start,uint64_t size,char *sender,int32_t *sender_port,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_udp_receive(udp,buffer,start,size,sender,sender_port,world->epoch,completed,state,output))
}
int32_t gizlang_services_udp_close(Gizlang_WorldServices *world,Gizlang_UDP *udp,Gizlang_IOCallback callback,void *user){
    Gizlang_IOOp *unused=NULL;Gizlang_IOOp **output=&unused;
    WORLD_SUBMIT(gizlang_udp_close(udp,world->epoch,completed,state))
}
int32_t gizlang_services_resolve(Gizlang_WorldServices *world,const char *host,char *address,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_io_resolve(world->services->io,host,world->epoch,address,completed,state,output))
}
int32_t gizlang_services_work(Gizlang_WorldServices *world,Gizlang_NativeWork work,void *work_state,Gizlang_IOCallback callback,void *user,Gizlang_IOOp **output){
    WORLD_SUBMIT(gizlang_io_work(world->services->io,work,work_state,world->epoch,completed,state,output))
}

int32_t gizlang_services_standard(Gizlang_WorldServices *world,int fd,Gizlang_TCP **out){
    int error=world_owner(world);if(error)return error;
    return gizlang_io_standard(world->services->io,world->epoch,fd,out);
}
int32_t gizlang_services_spawn(Gizlang_WorldServices *world,const char *program,char **args,
                              const char *cwd,char **env,const int modes[3],Gizlang_TCP *pipes[3],
                              const Gizlang_ProcessGrant *handed,int handed_count,int detached,
                              Gizlang_IOCallback callback,void *user,Gizlang_ChildProcess **out,int64_t *pid){
    if(out)*out=NULL;
    int error=world_owner(world);if(error)return error;
    if(!callback||!out)return GIZLANG_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return GIZLANG_SERVICES_MEMORY;
    world->pending++;
    error=gizlang_io_spawn(world->services->io,world->epoch,program,args,cwd,env,modes,pipes,handed,handed_count,detached,completed,state,out,pid);
    if(error&&!*out){world->pending--;gizlang_block_free(state,sizeof(*state));}
    return error;
}
int32_t gizlang_services_file_grant(Gizlang_WorldServices *world,int fd,uint32_t permissions,Gizlang_File *out){
    int error=world_owner(world);if(error)return error;
    return gizlang_fs_file_grant(world->services->resources,fd,permissions,world->epoch,out);
}
int32_t gizlang_services_file_descriptor(Gizlang_WorldServices *world,Gizlang_File file,uint32_t permission,int *out){
    int error=world_owner(world);if(error)return error;
    return gizlang_fs_file_descriptor(world->services->resources,file,world->epoch,permission,out);
}

int32_t gizlang_services_fs_temporary(Gizlang_WorldServices *world,Gizlang_FSCap *out,char path[GIZLANG_TEMPORARY_PATH]){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_temporary(world->services->resources,world->epoch,out,path);
}
int32_t gizlang_services_fs_stage(Gizlang_WorldServices *world,Gizlang_FSCap cap,const char *name,uint32_t length,Gizlang_File *out){
    int32_t error=world_owner(world);if(error)return error;
    return gizlang_fs_stage(world->services->resources,cap,world->epoch,name,length,out);
}
