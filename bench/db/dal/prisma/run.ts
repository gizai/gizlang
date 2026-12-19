import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {PrismaClient, Prisma} from '@prisma/client';
import pg from 'pg';

const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.equal(plan.pool, 1);
const db = new PrismaClient();
const admin = new pg.Client({connectionString: process.env.ADMIN_URL});
const epoch = 1704067200000;
const cursor = Math.floor(plan.size / 4);
let nextId = plan.size + 1;
const data = (id: number) => ({id, projectId: 1, userId: 1, title: 'task-' + id,
  status: 'open' as const, amount: new Prisma.Decimal('12.25'), createdAt: new Date(epoch + id), revision: 0});
await db.$connect();
await admin.connect();
const results: unknown[] = [];
try {
  for (const operation of plan.operations as string[]) {
    let revision = 0;
    const execute = async () => {
      if (operation === 'point') {
        const row = await db.task.findUniqueOrThrow({where: {id: cursor}});
        assert.equal(row.id, cursor); assert.equal(row.amount.toFixed(2), '12.25');
        return row.id;
      }
      if (operation === 'page') {
        const rows = await db.task.findMany({where: {status: 'open', OR: [
          {createdAt: {gt: new Date(epoch + cursor)}}, {createdAt: new Date(epoch + cursor), id: {gt: cursor}}]},
          orderBy: [{createdAt: 'asc'}, {id: 'asc'}], take: 50});
        assert.deepEqual(rows.map(r => r.id), Array.from({length:50}, (_, i) => (Math.floor(cursor / 3) + i + 1) * 3));
        return rows.map(r => r.id);
      }
      if (operation === 'include') {
        const rows = await db.project.findMany({relationLoadStrategy: 'join', orderBy: {id: 'asc'}, take: 100,
          include: {tasks: {where: {id: {lte: plan.size}}, orderBy: {id: 'asc'}}}});
        assert.equal(rows.length, 100);
        assert.equal(rows.reduce((n, r) => n + r.tasks.length, 0), 1000);
        for (const row of rows) for (let i=0; i<10; i++) assert.equal(row.tasks[i].id, row.id + i * plan.projects);
        return rows.map(r => [r.id, r.tasks.map(t => t.id)]);
      }
      if (operation === 'aggregate') {
        const rows = await db.task.groupBy({by: ['status'], where: {id: {lte: plan.size}}, _count: true, _sum: {amount: true}, orderBy: {status: 'asc'}});
        for (const row of rows) assert.equal(row._sum.amount!.toFixed(2), new Prisma.Decimal('12.25').mul(row._count).toFixed(2));
        assert.equal(rows.reduce((n,r) => n + r._count, 0), plan.size);
        return rows.map(r => [r.status, r._count, r._sum.amount!.toFixed(2)]).sort();
      }
      if (operation === 'insert') { const id = nextId++; assert.equal((await db.task.create({data: data(id), select: {id:true}})).id, id); return 1; }
      if (operation === 'batch') { const start=nextId; nextId+=1000; const r=await db.task.createMany({data: Array.from({length:1000}, (_,i) => data(start+i))}); assert.equal(r.count,1000); return r.count; }
      if (operation === 'revision') {
        const r = await db.task.updateMany({where: {id:1, revision}, data:{revision:{increment:1}}});
        assert.equal(r.count,1); revision++; return r.count;
      }
      if (operation === 'transaction') {
        const start=nextId; nextId+=3;
        await db.$transaction(async tx => { for (let i=0;i<3;i++) await tx.task.create({data:data(start+i), select:{id:true}}); });
        return 3;
      }
      if (operation === 'migration') {
        await db.$transaction(async tx => {
          await tx.$executeRaw`ALTER TABLE migration_tasks ADD COLUMN archived BOOLEAN`;
          const count=await tx.$executeRaw`UPDATE migration_tasks SET archived = FALSE`;
          assert.equal(count,1000000);
        }, {timeout:120000});
        return 1000000;
      }
      throw new Error('Unknown operation: ' + operation);
    };
    const warmups = operation === 'migration' ? 0 : plan.warmups;
    const samples = operation === 'migration' ? 1 : plan.samples;
    for(let i=0;i<warmups;i++) await execute();
    const count = async () => BigInt((await admin.query("SELECT COALESCE(sum(calls),0)::text AS n FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='dal')")).rows[0].n);
    const before = await count();
    const latencies:number[]=[]; let witness:unknown;
    for(let i=0;i<samples;i++) {const start=performance.now(); witness=await execute(); latencies.push(performance.now()-start);}
    const queries=Number((await count())-before);
    if(operation==='include') assert.ok(queries/samples < 100, 'Server query count shows N+1');
    const total=latencies.reduce((a,b)=>a+b,0); latencies.sort((a,b)=>a-b);
    if(operation==='revision') assert.equal((await db.task.updateMany({where:{id:1,revision:0},data:{revision:{increment:1}}})).count,0);
    if(operation==='transaction') assert.equal(await db.task.count({where:{id:{gte:nextId-3,lt:nextId}}}),3);
    results.push({operation,samples,p50_ms:latencies[Math.ceil(samples*.5)-1],p99_ms:latencies[Math.ceil(samples*.99)-1],
      ops_s:samples*1000/total,queries_per_op:queries/samples,rss_kb:process.memoryUsage().rss/1024,witness});
  }
  console.log(JSON.stringify({tool:'prisma',results}));
} finally {await db.$disconnect(); await admin.end();}
