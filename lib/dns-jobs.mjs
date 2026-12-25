import {inspect} from './domain-signals.mjs';

// Only internal job IDs cross the queue. No public job submission at free launch.
export async function scheduled(event,env){
 const now = Math.floor(event.scheduledTime/1000);
 let cursor = '';
 for(;;){
  const {results} = await env.DB.prepare('SELECT id,due FROM dns_jobs WHERE due<=? AND id>? ORDER BY id LIMIT 100').bind(now,cursor).all();
  if(!results.length) break;
  await env.DNS_JOBS.sendBatch(results.map(body=>({body})));
  cursor=results.at(-1).id;
 }
}
export async function queue(batch,env){
 for(const message of batch.messages){
  const {id,due}=message.body;
  const job=await env.DB.prepare('SELECT host,weekly,result FROM dns_jobs WHERE id=? AND due=?').bind(id,due).first();
  if(job){
   const result=await inspect(job.host);
   const next=job.weekly ? Math.floor(Date.now()/1000)+6*86400 : null;
   await env.DB.prepare(`UPDATE dns_jobs SET due=?,result=?, previous_success=CASE
    WHEN json_extract(result,'$[2]')='' THEN result ELSE previous_success END
    WHERE id=? AND due=?`).bind(next,JSON.stringify(result),id,due).run();
  }
  message.ack();
 }
}
