import test from 'node:test'
import assert from 'node:assert/strict'
import {requestFor,run,snapshot} from './agent.js'
import {createFalClient} from '@fal-ai/client'
const view={id:'r1',status:'completed',fal:{conversation_id:'c1',phase:'finished'},artifacts:[],pending_inputs:[],output_text:'Done'}
test('installed alpha exposes streaming, uploads and decisions',()=>{
  const c=createFalClient()
  for(const f of [c.agent.stream,c.agent.responses.answer,c.agent.responses.stream,c.storage.upload])assert.equal(typeof f,'function')
})
test('reject blank or oversize input',()=>{
  for(const prompt of [' ','a'.repeat(2401)])assert.throws(()=>requestFor({prompt}))
})
test('refine in conversation with media reference',()=>{
  const req=requestFor({prompt:'lighter',conversation:'c1',artifact:'a1'})
  assert.equal(req.conversation,'c1')
  assert.deepEqual(req.input[0].content[1],{type:'fal.input_artifact',artifact_id:'a1'})
})
test('new upload supersedes previous artifact',async()=>{
  const c={storage:{upload:async f=>{assert.equal(f.type,'image/png');return 'https://example.com/file'}},
    agent:{async *stream(req){assert.equal(req.input[0].content[1].type,'input_image');yield view}}}
  for await(const result of run(c,{prompt:'edit',photo:'data:image/png;base64,AAAA',artifact:'a1'}))assert.equal(result.text,'Done')
})
test('ignore thumbnail and non-HTTPS media',()=>{
  const files=[{url:'https://example.com/thumb',mime_type:'image/jpeg'},{url:'http://example.com/bad',mime_type:'video/mp4'},{url:'https://example.com/movie',mime_type:'video/mp4'}]
  assert.deepEqual(snapshot({...view,artifacts:[{id:'a',media_type:'video',files}]}).media,[{id:'a',url:files[2].url,video:true}])
})
for(const kind of ['answers','approval'])test(kind+' resumes existing response',async()=>{
  const calls=[]
  const c={agent:{responses:{answer:async(id,data)=>calls.push([id,data.answer.kind]),async *stream(id){calls.push(id);yield view}}}}
  for await(const result of run(c,{id:'r1',request:'q1',answer:{kind}}))assert.equal(result.id,'r1')
  assert.deepEqual(calls,[['r1',kind],'r1'])
})
test('reconnect without creating a new task',async()=>{
  const c={agent:{responses:{async *stream(id){assert.equal(id,'r1');yield view}}}}
  for await(const result of run(c,{resume:'r1'}))assert.equal(result.phase,'finished')
})
test('surface pending input and failed state',()=>{
  assert.equal(snapshot({...view,pending_inputs:[{id:'q1'}]}).pending.id,'q1')
  assert.ok(snapshot({...view,status:'failed'}).error)
})
