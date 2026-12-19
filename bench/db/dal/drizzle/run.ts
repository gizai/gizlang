import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {performance} from 'node:perf_hooks';
import {drizzle} from 'drizzle-orm/node-postgres';
import {and, or, eq, gt, lte, gte, lt, asc, count, sum, sql} from 'drizzle-orm';
import pg from 'pg';
import * as schema from './schema.js';
const {tasks, projects} = schema;
const plan = JSON.parse(readFileSync(process.argv[2], 'utf8'));
assert.equal(plan.pool,1);
const pool = new pg.Pool({connectionString:process.env.DATABASE_URL,max:plan.pool});
const db = drizzle(pool,{schema});
const admin = new pg.Client({connectionString:process.env.ADMIN_URL});
await admin.connect(); await pool.query('SELECT 1');
const epoch=1704067200000; const cursor=Math.floor(plan.size/4); let nextId=plan.size+1;
const data=(id:number)=>({id,projectId:1,userId:1,title:'task-'+id,status:'open' as const,
  amount:'12.25',createdAt:new Date(epoch+id),revision:0});
const results:unknown[]=[];
try {
  for(const operation of plan.operations as string[]) {
    let revision=0;
    const execute=async()=>{
      if(operation==='point') {
        const rows=await db.select().from(tasks).where(eq(tasks.id,cursor));
        assert.equal(rows.length,1);assert.equal(rows[0].amount,'12.25');return rows[0].id;
      }
      if(operation==='page') {
        const rows=await db.select().from(tasks).where(and(eq(tasks.status,'open'),or(gt(tasks.createdAt,new Date(epoch+cursor)),and(eq(tasks.createdAt,new Date(epoch+cursor)),gt(tasks.id,cursor)))))
          .orderBy(asc(tasks.createdAt),asc(tasks.id)).limit(50);
        assert.deepEqual(rows.map(r=>r.id),Array.from({length:50},(_,i)=>(Math.floor(cursor/3)+i+1)*3));return rows.map(r=>r.id);
      }
      if(operation==='include') {
        const rows=await db.query.projects.findMany({orderBy:[asc(projects.id)],limit:100,
          with:{tasks:{where:lte(tasks.id,plan.size),orderBy:[asc(tasks.id)]}}});
        assert.equal(rows.length,100);assert.equal(rows.reduce((n,r)=>n+r.tasks.length,0),1000);
        for(const row of rows)for(let i=0;i<10;i++)assert.equal(row.tasks[i].id,row.id+i*plan.projects);
        return rows.map(r=>[r.id,r.tasks.map(t=>t.id)]);
      }
      if(operation==='aggregate') {
        const rows=await db.select({status:tasks.status,n:count(),amount:sum(tasks.amount)}).from(tasks).where(lte(tasks.id,plan.size)).groupBy(tasks.status).orderBy(asc(tasks.status));
        for(const row of rows)assert.equal(row.amount,`${BigInt(row.n)*1225n/100n}.${(BigInt(row.n)*1225n%100n).toString().padStart(2,'0')}`);
        assert.equal(rows.reduce((n,r)=>n+r.n,0),plan.size);return rows.map(r=>[r.status,r.n,r.amount]).sort();
      }
      if(operation==='insert'){const id=nextId++;const rows=await db.insert(tasks).values(data(id)).returning({id:tasks.id});assert.equal(rows[0].id,id);return 1;}
      if(operation==='batch'){const start=nextId;nextId+=1000;const r=await db.insert(tasks).values(Array.from({length:1000},(_,i)=>data(start+i)));assert.equal(r.rowCount,1000);return r.rowCount;}
      if(operation==='revision'){const r=await db.update(tasks).set({revision:sql`${tasks.revision}+1`}).where(and(eq(tasks.id,1),eq(tasks.revision,revision)));assert.equal(r.rowCount,1);revision++;return r.rowCount;}
      if(operation==='transaction'){const start=nextId;nextId+=3;await db.transaction(async tx=>{for(let i=0;i<3;i++)await tx.insert(tasks).values(data(start+i)).returning({id:tasks.id});});return 3;}
      if(operation==='migration'){await db.transaction(async tx=>{await tx.execute(sql`ALTER TABLE migration_tasks ADD COLUMN archived BOOLEAN`);const r=await tx.execute(sql`UPDATE migration_tasks SET archived=FALSE`);assert.equal(r.rowCount,1000000);});return 1000000;}
      throw new Error('Unknown operation: '+operation);
    };
    const warmups=operation==='migration'?0:plan.warmups;const samples=operation==='migration'?1:plan.samples;
    for(let i=0;i<warmups;i++)await execute();
    const counter=async()=>BigInt((await admin.query("SELECT COALESCE(sum(calls),0)::text AS n FROM pg_stat_statements WHERE userid=(SELECT oid FROM pg_roles WHERE rolname='dal')")).rows[0].n);
    const before=await counter();const latencies:number[]=[];let witness:unknown;
    for(let i=0;i<samples;i++){const start=performance.now();witness=await execute();latencies.push(performance.now()-start);}
    const queries=Number((await counter())-before);
    if(operation==='include')assert.ok(queries/samples<100,'Server query count shows N+1');
    const total=latencies.reduce((a,b)=>a+b,0);latencies.sort((a,b)=>a-b);
    if(operation==='revision')assert.equal((await db.update(tasks).set({revision:sql`${tasks.revision}+1`}).where(and(eq(tasks.id,1),eq(tasks.revision,0)))).rowCount,0);
    if(operation==='transaction')assert.equal((await db.select({n:count()}).from(tasks).where(and(gte(tasks.id,nextId-3),lt(tasks.id,nextId))))[0].n,3);
    results.push({operation,samples,p50_ms:latencies[Math.ceil(samples*.5)-1],p99_ms:latencies[Math.ceil(samples*.99)-1],ops_s:samples*1000/total,
      queries_per_op:queries/samples,rss_kb:process.memoryUsage().rss/1024,witness});
  }
  console.log(JSON.stringify({tool:'drizzle',results}));
}finally{await pool.end();await admin.end();}
