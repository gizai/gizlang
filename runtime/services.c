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

struct Vok_Services {
    const void *owner;
    Vok_Resources *resources;
    Vok_IO *io;
    Vok_WorldServices *worlds;
    Vok_ServiceCall *calls;
    Vok_ServiceLimits limits;
    uint32_t world_count,closing;
};
struct Vok_WorldServices {
    Vok_Services *services;
    Vok_WorldServices *previous,*next;
    Vok_Heap *heap;
    uint64_t epoch,references,active_calls,pending;
};
/* Generated code links its root frame onto ctx->world_services->heap->roots itself (compiler/managed.vok
 * enterManaged), at these offsets. */
VOK_ABI_ASSERT(offsetof(Vok_Context,world_services)==40,"generated root push: context World offset");
VOK_ABI_ASSERT(offsetof(Vok_WorldServices,heap)==24,"generated root push: World heap offset");
static int32_t owner(Vok_Services *services){
    if(!services)return VOK_SERVICES_ARGUMENT;
    if(services->owner!=vok_thread())return VOK_SERVICES_THREAD;
    return services->closing?VOK_SERVICES_BUSY:0;
}
static int32_t world_owner(Vok_WorldServices *world){
    return world?owner(world->services):VOK_SERVICES_ARGUMENT;
}
Vok_Services *vok_services_create(Vok_ServiceLimits limits){
    if(!limits.worlds||limits.worlds>1000000||!limits.pending)return NULL;
    Vok_Services *services=calloc(1,sizeof(*services));if(!services)return NULL;
    services->resources=vok_resources_create(limits.resources,limits.borrows);
    if(!services->resources){free(services);return NULL;}
    services->io=vok_io_create(limits.pending);
    if(!services->io){vok_resources_destroy(services->resources);free(services);return NULL;}
    services->owner=vok_thread();services->limits=limits;return services;
}
Vok_Services *vok_services_create_with_limits(const Vok_ServiceLimits *limits){
    return limits?vok_services_create(*limits):NULL;
}
int32_t vok_services_destroy(Vok_Services **pointer){
    if(!pointer)return VOK_SERVICES_ARGUMENT;
    Vok_Services *services=*pointer;int32_t error=owner(services);if(error)return error;
    if(services->world_count||services->calls)return VOK_SERVICES_BUSY;
    /* Check both owners before mutating either. No callback can interleave on
     * this thread; ordinary destructors run only after IO has been destroyed. */
    error=vok_resources_can_destroy(services->resources);if(error)return error;
    error=vok_io_can_destroy(services->io);if(error)return error;
    services->closing=1;
    error=vok_io_destroy(services->io);if(error){services->closing=0;return error;}
    error=vok_resources_destroy(services->resources);free(services);*pointer=NULL;return error;
}
int32_t vok_services_run(Vok_Services *services,int32_t wait){
    int32_t error=owner(services);if(error)return error;
    return vok_io_run(services->io,wait);
}
uint64_t vok_services_io_pending(Vok_Services *services,int standing){
    return owner(services)?0:vok_io_pending(services->io,standing);
}
int32_t vok_world_services_create(Vok_Services *services,uint64_t epoch,Vok_WorldServices **output){
    if(output)*output=NULL;int32_t error=owner(services);if(error)return error;
    if(!output||!epoch)return VOK_SERVICES_ARGUMENT;
    if(services->world_count>=services->limits.worlds)return VOK_SERVICES_LIMIT;
    for(Vok_WorldServices *world=services->worlds;world;world=world->next)
        if(world->epoch==epoch)return VOK_SERVICES_WORLD;
    Vok_WorldServices *world=calloc(1,sizeof(*world));if(!world)return VOK_SERVICES_MEMORY;
    world->heap=vok_heap_create();
    if(!world->heap){free(world);return VOK_SERVICES_MEMORY;}
    world->services=services;world->epoch=epoch;world->references=1;
    world->next=services->worlds;if(world->next)world->next->previous=world;
    services->worlds=world;services->world_count++;*output=world;return 0;
}
int32_t vok_world_services_retain(Vok_WorldServices *world){
    int32_t error=world_owner(world);if(error)return error;
    if(world->references==UINT64_MAX)return VOK_SERVICES_LIMIT;
    world->references++;return 0;
}
int32_t vok_world_services_barrier(Vok_WorldServices *world,Vok_ServiceBarrier *output){
    if(output)memset(output,0,sizeof(*output));int32_t error=world_owner(world);if(error)return error;
    if(!output)return VOK_SERVICES_ARGUMENT;
    output->world=world->epoch;output->active_calls=world->active_calls;output->pending=world->pending;
    output->live_objects=vok_heap_live_objects(world->heap);output->live_bytes=vok_heap_live_bytes(world->heap);
    if(world->active_calls)output->blockers|=VOK_BARRIER_CALL;
    if(world->pending)output->blockers|=VOK_BARRIER_IO;
    error=vok_heap_can_destroy(world->heap);
    if(error==VOK_HEAP_BUSY)output->blockers|=VOK_BARRIER_HEAP_LEASE;else if(error)return error;
    error=vok_resources_world_idle(world->services->resources,world->epoch);
    if(error==VOK_RESOURCE_BUSY)output->blockers|=VOK_BARRIER_RESOURCE;else if(error)return error;
    return 0;
}
int32_t vok_world_services_release(Vok_WorldServices **pointer){
    if(!pointer)return VOK_SERVICES_ARGUMENT;
    Vok_WorldServices *world=*pointer;int32_t error=world_owner(world);if(error)return error;
    if(world->references>1){world->references--;*pointer=NULL;return 0;}
    Vok_ServiceBarrier barrier;error=vok_world_services_barrier(world,&barrier);if(error)return error;
    if(barrier.blockers)return VOK_SERVICES_BUSY;
    error=vok_heap_destroy(world->heap);if(error)return error;
    Vok_Services *services=world->services;
    if(world->previous)world->previous->next=world->next;else services->worlds=world->next;
    if(world->next)world->next->previous=world->previous;
    services->world_count--;free(world);*pointer=NULL;return 0;
}
Vok_Heap *vok_world_services_heap(Vok_WorldServices *world){
    return world_owner(world)?NULL:world->heap;
}
Vok_WorldServices *vok_services_context(Vok_Context *context){
    if(!context||!context->world_services)return NULL;
    Vok_WorldServices *world=context->world_services;
    if(world_owner(world)||!world->active_calls)return NULL;
    /* Exact active activation, not merely another call in the same World.
     * Generated functions reuse this context; native host reentrancy may have
     * an older active context below the current top service call. */
    for(Vok_ServiceCall *call=world->services->calls;call;call=call->previous)
        if(&call->context==context&&call->world==world)return world;
    return NULL;
}
/* The innermost service call this thread entered: set by enter, taken back by leave. A call of this thread passed
 * the owner check when it entered, and its World cannot close while it is active. */
static VOK_TLS Vok_ServiceCall *innermost;
Vok_Heap *vok_services_heap(Vok_Context *context){
    /* Each generated call asks this, for its root push and pop: the innermost call first, one thread-local read,
     * and no owner check or walk of the calls (JS call cost, 2026-10-15). A miss (native reentrancy) walks. */
    Vok_ServiceCall *call=innermost;
    if(call&&context==&call->context)return call->world->heap;
    Vok_WorldServices *world=vok_services_context(context);return world?world->heap:NULL;
}
int32_t vok_services_enter(Vok_WorldServices *world,Vok_ServiceCall *call,
                             const Vok_HeapValueRoot *values,uint32_t count){
    int32_t error=world_owner(world);if(error)return error;
    if(!call||call->world)return VOK_SERVICES_ARGUMENT;
    error=vok_heap_push_value_roots(world->heap,&call->roots,values,count);if(error)return error;
    call->context=vok_context();call->context.world_services=world;
    call->world=world;call->previous=world->services->calls;
    world->services->calls=call;world->active_calls++;innermost=call;return 0;
}
int32_t vok_services_leave(Vok_ServiceCall *call){
    if(!call)return VOK_SERVICES_ARGUMENT;Vok_WorldServices *world=call->world;
    int32_t error=world_owner(world);if(error)return error;
    if(world->services->calls!=call)return VOK_SERVICES_BUSY;
    error=vok_heap_pop_roots(&call->roots);if(error)return error;
    world->services->calls=call->previous;world->active_calls--;
    if(innermost==call)innermost=call->previous;
    memset(call,0,sizeof(*call));return 0;
}
typedef struct {Vok_WorldServices *world;Vok_IOCallback callback;void *user;} Completion;
static Completion *completion(Vok_WorldServices *world,Vok_IOCallback callback,void *user){
    Completion *state=vok_block_alloc(sizeof(*state));if(state)*state=(Completion){world,callback,user};return state;
}
static void completed(void *user,Vok_IOResult result){
    Completion *state=user;Vok_WorldServices *world=state->world;
    /* Pin code/storage through the user callback, including inline reentrancy
     * of cancellation and new submissions. Cancel request is not completion. */
    state->callback(state->user,result);world->pending--;vok_block_free(state,sizeof(*state));
}
int32_t vok_services_signal_open(Vok_WorldServices *world,int standing,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return VOK_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY;
    world->pending++;
    error=vok_io_signal_open(world->services->io,world->epoch,standing,completed,state,output);
    if(error){world->pending--;vok_block_free(state,sizeof(*state));}return error;
}
int32_t vok_services_timer(Vok_WorldServices *world,uint64_t delay,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return VOK_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY;
    world->pending++;
    error=vok_io_timer(world->services->io,delay,world->epoch,completed,state,output);
    if(error){world->pending--;vok_block_free(state,sizeof(*state));}return error;
}
int32_t vok_services_fs_grant(Vok_WorldServices *world,int32_t fd,uint32_t permissions,Vok_FSCap *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_grant(world->services->resources,fd,permissions,world->epoch,output);
}
int32_t vok_services_fs_attenuate(Vok_WorldServices *world,Vok_FSCap cap,uint32_t permissions,Vok_FSCap *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_attenuate(world->services->resources,cap,world->epoch,permissions,output);
}
int32_t vok_services_fs_open(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,uint32_t permissions,Vok_File *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_open(world->services->resources,cap,world->epoch,path,length,permissions,output);
}
int32_t vok_services_fs_open_path(Vok_WorldServices *world,const char *path,uint32_t length,uint32_t permissions,Vok_File *output){
    if(output)*output=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_open_path(world->services->resources,world->epoch,path,length,permissions,output);
}
int32_t vok_services_fs_remove(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_remove(world->services->resources,cap,world->epoch,path,length);
}
int32_t vok_services_fs_touch(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_touch(world->services->resources,cap,world->epoch,path,length);
}
int32_t vok_services_fs_make(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_make(world->services->resources,cap,world->epoch,path,length);
}
int32_t vok_services_fs_read_link(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,char target[VOK_FS_PATH_CAPACITY],uint32_t *size){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_read_link(world->services->resources,cap,world->epoch,path,length,target,size);
}
int32_t vok_services_fs_make_link(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,const char *target,uint32_t size){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_make_link(world->services->resources,cap,world->epoch,path,length,target,size);
}
int32_t vok_services_fs_attribute(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,const char *name,uint32_t size,
                                      char value[VOK_FS_ATTRIBUTE_CAPACITY],uint32_t *read){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_attribute(world->services->resources,cap,world->epoch,path,length,name,size,value,read);
}
int32_t vok_services_fs_set_attribute(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,const char *name,uint32_t size,
                                          const char *value,uint32_t bytes){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_set_attribute(world->services->resources,cap,world->epoch,path,length,name,size,value,bytes);
}
int32_t vok_services_fs_watch(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,int *fd){
    *fd=-1;int32_t error=world_owner(world);if(error)return error;return vok_fs_watch(world->services->resources,cap,world->epoch,path,length,fd);
}
int32_t vok_services_fs_watch_add(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,int into,int *wd){
    *wd=-1;int32_t error=world_owner(world);if(error)return error;return vok_fs_watch_add(world->services->resources,cap,world->epoch,path,length,into,wd);
}
int32_t vok_services_fs_clone_file(Vok_WorldServices *world,Vok_FSCap cap,Vok_FSCap target,const char *from,uint32_t length,const char *to,uint32_t size,uint32_t immutable,Vok_FSOffload offload,void *offload_state){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_clone_file(world->services->resources,cap,target,world->epoch,from,length,to,size,immutable,offload,offload_state);
}
int32_t vok_services_fs_info(Vok_WorldServices *world,Vok_File file,uint64_t *size,int64_t *modified){
    *size=0;*modified=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_info(world->services->resources,file,world->epoch,size,modified);
}
int32_t vok_services_fs_lock(Vok_WorldServices *world,Vok_File file,int32_t *taken){
    *taken=0;int32_t error=world_owner(world);if(error)return error;
    return vok_fs_file_lock(world->services->resources,file,world->epoch,taken);
}
int32_t vok_services_fs_entries(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,Vok_Resource *out){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_entries(world->services->resources,cap,world->epoch,path,length,out);
}
int32_t vok_services_fs_entries_read(Vok_WorldServices *world,Vok_Resource entries,uint32_t limit,char **names,size_t *size){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_entries_read(world->services->resources,entries,world->epoch,limit,names,size);
}
int32_t vok_services_fs_path_info(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,int64_t out[4]){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_path_info(world->services->resources,cap,world->epoch,path,length,out);
}
int32_t vok_services_fs_file_info(Vok_WorldServices *world,Vok_File file,int64_t out[4]){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_file_info(world->services->resources,file,world->epoch,out);
}
int32_t vok_services_fs_set_mode(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,uint32_t mode){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_set_mode(world->services->resources,cap,world->epoch,path,length,mode);
}
int32_t vok_services_fs_rename(Vok_WorldServices *world,Vok_FSCap cap,const char *from,uint32_t from_length,const char *to,uint32_t to_length){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_rename(world->services->resources,cap,world->epoch,from,from_length,to,to_length);
}
int32_t vok_services_fs_rename_to(Vok_WorldServices *world,Vok_FSCap cap,Vok_FSCap destination,const char *from,uint32_t from_length,const char *to,uint32_t to_length,uint32_t no_replace){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_rename_to(world->services->resources,cap,destination,world->epoch,from,from_length,to,to_length,no_replace);
}
int32_t vok_services_fs_file_mode(Vok_WorldServices *world,Vok_File file,uint32_t mode){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_file_mode(world->services->resources,file,world->epoch,mode);
}
int32_t vok_services_fs_file_touch(Vok_WorldServices *world,Vok_File file){
    int32_t error=world_owner(world);if(error)return error;return vok_fs_file_touch(world->services->resources,file,world->epoch);
}
int32_t vok_services_fs_sub(Vok_WorldServices *world,Vok_FSCap cap,const char *path,uint32_t length,Vok_FSCap *output){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_sub(world->services->resources,cap,world->epoch,path,length,output);
}
int32_t vok_services_fs_control(Vok_WorldServices *world,Vok_Resource resource,uint32_t directory,uint32_t kind,int64_t length,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return VOK_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY;
    world->pending++;
    error=vok_fs_control(world->services->resources,world->services->io,resource,world->epoch,directory,kind,length,completed,state,output);
    if(error){world->pending--;vok_block_free(state,sizeof(*state));}return error;
}
static int32_t file_submit(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,
                          uint64_t start,uint64_t size,int64_t offset,Vok_IOCallback callback,void *user,Vok_IOOp **output,uint32_t write){
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error;
    if(!callback||!output)return VOK_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY;
    world->pending++;
    if(write)error=vok_fs_write(world->services->resources,world->services->io,file,world->epoch,buffer,start,size,offset,completed,state,output);
    else error=vok_fs_read(world->services->resources,world->services->io,file,world->epoch,buffer,start,size,offset,completed,state,output);
    if(error){world->pending--;vok_block_free(state,sizeof(*state));}return error;
}
int32_t vok_services_fs_read(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    return file_submit(world,file,buffer,start,size,offset,callback,user,output,0);
}
int32_t vok_services_fs_read_now(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred){
    if(world_owner(world))return VOK_FS_LATER;
    return vok_fs_read_now(world->services->resources,file,world->epoch,buffer,start,size,offset,transferred);
}
int32_t vok_services_fs_read_many_now(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,const int64_t *parts,int64_t count,uint64_t total){
    if(world_owner(world))return VOK_FS_LATER;
    return vok_fs_read_many_now(world->services->resources,file,world->epoch,buffer,parts,count,total);
}
int32_t vok_services_fs_write(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    return file_submit(world,file,buffer,start,size,offset,callback,user,output,1);
}
int32_t vok_services_fs_write_now(Vok_WorldServices *world,Vok_File file,Vok_Buffer *buffer,uint64_t start,uint64_t size,int64_t offset,uint64_t *transferred){
    if(world_owner(world))return VOK_FS_LATER;
    return vok_fs_write_now(world->services->resources,file,world->epoch,buffer,start,size,offset,transferred);
}
int32_t vok_services_close(Vok_WorldServices *world,Vok_Resource resource){
    int32_t error=world_owner(world);if(error)return error;
    /* Validate World without borrowing or knowing the concrete resource kind.
     * The table owner performs this close atomically; no forgeable kind adapter. */
    return vok_resource_close_world(world->services->resources,resource,world->epoch);
}

/* Every TCP/UDP/DNS completion goes through `completed`, so the World counts it. */
#define WORLD_SUBMIT(call) \
    if(output)*output=NULL;int32_t error=world_owner(world);if(error)return error; \
    if(!callback||!output)return VOK_SERVICES_ARGUMENT; \
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY; \
    world->pending++;error=(call); \
    if(error){world->pending--;vok_block_free(state,sizeof(*state));} \
    return error;
Vok_TCP *vok_services_tcp_create(Vok_WorldServices *world){
    return world_owner(world)?NULL:vok_tcp_create(world->services->io,world->epoch);
}
int32_t vok_services_tcp_connect(Vok_WorldServices *world,Vok_TCP *tcp,const char *address,uint16_t port,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_tcp_connect(tcp,address,port,world->epoch,completed,state,output))
}
int32_t vok_services_tcp_listen(Vok_WorldServices *world,Vok_TCP *tcp,const char *address,uint16_t port,int32_t shared,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_listen(tcp,address,port,SOMAXCONN,shared,world->epoch,bound);
}
int32_t vok_services_tcp_peer(Vok_WorldServices *world,Vok_TCP *tcp,char *text,int32_t length){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_peer(tcp,world->epoch,text,length);
}
int32_t vok_services_tcp_backlog(Vok_WorldServices *world,Vok_TCP *tcp,int32_t backlog){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_backlog(tcp,backlog,world->epoch);
}
Vok_TCP *vok_services_unix_create(Vok_WorldServices *world){
    return world_owner(world)?NULL:vok_unix_create(world->services->io,world->epoch);
}
int32_t vok_services_unix_listen(Vok_WorldServices *world,Vok_TCP *tcp,const char *path){
    int32_t error=world_owner(world);if(error)return error;
    return vok_unix_listen(tcp,path,world->epoch);
}
int32_t vok_services_unix_connect(Vok_WorldServices *world,Vok_TCP *tcp,const char *path,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_unix_connect(tcp,path,world->epoch,completed,state,output))
}
int32_t vok_services_unix_open(Vok_WorldServices *world,Vok_TCP *tcp,int fd){
    int32_t error=world_owner(world);if(error)return error;
    return vok_unix_open(tcp,fd,world->epoch);
}
int32_t vok_services_unix_descriptor(Vok_WorldServices *world,Vok_TCP *tcp,int *fd){
    int32_t error=world_owner(world);if(error)return error;
    return vok_unix_descriptor(tcp,world->epoch,fd);
}
int32_t vok_services_tcp_open(Vok_WorldServices *world,Vok_TCP *tcp,int fd){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_open(tcp,fd,world->epoch);
}
int32_t vok_services_tcp_descriptor(Vok_WorldServices *world,Vok_TCP *tcp,int *fd){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_descriptor(tcp,world->epoch,fd);
}
int32_t vok_services_tcp_adopt(Vok_WorldServices *world,Vok_TCP *tcp,int fd,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_adopt(tcp,fd,world->epoch,bound);
}
int32_t vok_services_tcp_accept(Vok_WorldServices *world,Vok_TCP *tcp,Vok_TCP **accepted,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_tcp_accept(tcp,world->epoch,accepted,completed,state,output))
}
int32_t vok_services_tcp_read(Vok_WorldServices *world,Vok_TCP *tcp,Vok_Buffer *buffer,uint64_t start,uint64_t size,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_tcp_read(tcp,buffer,start,size,world->epoch,completed,state,output))
}
int32_t vok_services_tcp_write(Vok_WorldServices *world,Vok_TCP *tcp,Vok_Buffer *buffer,uint64_t start,uint64_t size,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_tcp_write(tcp,buffer,start,size,world->epoch,completed,state,output))
}
int32_t vok_services_tcp_stream(Vok_WorldServices *world,Vok_TCP *tcp,Vok_TCPAllocate allocate,Vok_TCPDeliver deliver,void *user){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_stream(tcp,world->epoch,allocate,deliver,user);
}
int64_t vok_services_tcp_try_write(Vok_WorldServices *world,Vok_TCP *tcp,const void *data,uint64_t size){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_try_write(tcp,data,size,world->epoch);
}
int32_t vok_services_tcp_shutdown(Vok_WorldServices *world,Vok_TCP *tcp){
    int32_t error=world_owner(world);if(error)return error;
    return vok_tcp_shutdown(tcp,world->epoch);
}
int32_t vok_services_tcp_close(Vok_WorldServices *world,Vok_TCP *tcp,Vok_IOCallback callback,void *user){
    Vok_IOOp *unused=NULL;Vok_IOOp **output=&unused;
    WORLD_SUBMIT(vok_tcp_close(tcp,world->epoch,completed,state))
}
Vok_UDP *vok_services_udp_create(Vok_WorldServices *world){
    return world_owner(world)?NULL:vok_udp_create(world->services->io,world->epoch);
}
int32_t vok_services_udp_bind(Vok_WorldServices *world,Vok_UDP *udp,const char *address,uint16_t port,int32_t *bound){
    int32_t error=world_owner(world);if(error)return error;
    return vok_udp_bind(udp,address,port,world->epoch,bound);
}
int64_t vok_services_udp_try_send(Vok_WorldServices *world,Vok_UDP *udp,const char *address,uint16_t port,const void *data,uint64_t size){
    int32_t error=world_owner(world);if(error)return error;
    return vok_udp_try_send(udp,address,port,data,size,world->epoch);
}
int64_t vok_services_udp_try_receive(Vok_WorldServices *world,Vok_UDP *udp,void *data,uint64_t size,char *sender,int32_t *sender_port){
    int32_t error=world_owner(world);if(error)return error;
    return vok_udp_try_receive(udp,data,size,sender,sender_port,world->epoch);
}
int64_t vok_services_udp_option(Vok_WorldServices *world,Vok_UDP *udp,int32_t which,int64_t value){
    int32_t error=world_owner(world);if(error)return error;
    return vok_udp_option(udp,which,value,world->epoch);
}
int32_t vok_services_udp_send(Vok_WorldServices *world,Vok_UDP *udp,const char *address,uint16_t port,Vok_Buffer *buffer,uint64_t start,uint64_t size,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_udp_send(udp,address,port,buffer,start,size,world->epoch,completed,state,output))
}
int32_t vok_services_udp_receive(Vok_WorldServices *world,Vok_UDP *udp,Vok_Buffer *buffer,uint64_t start,uint64_t size,char *sender,int32_t *sender_port,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_udp_receive(udp,buffer,start,size,sender,sender_port,world->epoch,completed,state,output))
}
int32_t vok_services_udp_close(Vok_WorldServices *world,Vok_UDP *udp,Vok_IOCallback callback,void *user){
    Vok_IOOp *unused=NULL;Vok_IOOp **output=&unused;
    WORLD_SUBMIT(vok_udp_close(udp,world->epoch,completed,state))
}
int32_t vok_services_resolve(Vok_WorldServices *world,const char *host,char *address,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_io_resolve(world->services->io,host,world->epoch,address,completed,state,output))
}
int32_t vok_services_work(Vok_WorldServices *world,Vok_NativeWork work,void *work_state,Vok_IOCallback callback,void *user,Vok_IOOp **output){
    WORLD_SUBMIT(vok_io_work(world->services->io,work,work_state,world->epoch,completed,state,output))
}

int32_t vok_services_standard(Vok_WorldServices *world,int fd,Vok_TCP **out){
    int error=world_owner(world);if(error)return error;
    return vok_io_standard(world->services->io,world->epoch,fd,out);
}
int32_t vok_services_spawn(Vok_WorldServices *world,const char *program,char **args,
                              const char *cwd,char **env,const int modes[3],Vok_TCP *pipes[3],
                              const Vok_ProcessGrant *handed,int handed_count,int detached,
                              Vok_IOCallback callback,void *user,Vok_ChildProcess **out,int64_t *pid){
    if(out)*out=NULL;
    int error=world_owner(world);if(error)return error;
    if(!callback||!out)return VOK_SERVICES_ARGUMENT;
    Completion *state=completion(world,callback,user);if(!state)return VOK_SERVICES_MEMORY;
    world->pending++;
    error=vok_io_spawn(world->services->io,world->epoch,program,args,cwd,env,modes,pipes,handed,handed_count,detached,completed,state,out,pid);
    if(error&&!*out){world->pending--;vok_block_free(state,sizeof(*state));}
    return error;
}
int32_t vok_services_file_grant(Vok_WorldServices *world,int fd,uint32_t permissions,Vok_File *out){
    int error=world_owner(world);if(error)return error;
    return vok_fs_file_grant(world->services->resources,fd,permissions,world->epoch,out);
}
int32_t vok_services_file_descriptor(Vok_WorldServices *world,Vok_File file,uint32_t permission,int *out){
    int error=world_owner(world);if(error)return error;
    return vok_fs_file_descriptor(world->services->resources,file,world->epoch,permission,out);
}

int32_t vok_services_fs_temporary(Vok_WorldServices *world,Vok_FSCap *out,char path[VOK_TEMPORARY_PATH]){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_temporary(world->services->resources,world->epoch,out,path);
}
int32_t vok_services_fs_stage(Vok_WorldServices *world,Vok_FSCap cap,const char *name,uint32_t length,Vok_File *out){
    int32_t error=world_owner(world);if(error)return error;
    return vok_fs_stage(world->services->resources,cap,world->epoch,name,length,out);
}
