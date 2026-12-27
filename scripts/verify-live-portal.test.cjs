'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {smoke}=require('./verify-live-portal.cjs');
const base='https://example.test';
const commit='a'.repeat(40);
function fixture(overrides={}){
  const calls=[];
  global.fetch=async (url,options)=>{
    const path=new URL(url).pathname;
    calls.push({path,accept:options.headers.Accept});
    const responses={
      '/api/public/build-info':()=>Response.json({status:'UP',commit,codeComplianceVerified:false,numericDatasetVerified:false}),
      '/api/public/client-health':()=>Response.json({status:'UP'}),
      '/api/public/auth-options':()=>Response.json({password:true}),
      '/index.html':()=>new Response('Electrical Workbench',{headers:{'Content-Type':'text/html'}}),
      '/privacy.html':()=>new Response('Privacy policy',{headers:{'Content-Type':'text/html'}}),
      '/support.html':()=>new Response('Support',{headers:{'Content-Type':'text/html'}}),
      '/terms.html':()=>new Response('Terms',{headers:{'Content-Type':'text/html'}}),
      '/downloads.html':()=>new Response('Downloads',{headers:{'Content-Type':'text/html'}}),
      '/account-deletion.html':()=>new Response('Request account deletion',{headers:{'Content-Type':'text/html'}}),
      '/api/admin/account-deletion-requests':()=>new Response(null,{status:401})
    };
    return (overrides[path]||responses[path])();
  };
  return calls;
}
test('checks correct deployment, public HTML and protected queue',async()=>{
  const original=global.fetch;
  try{
    const calls=fixture();
    const result=await smoke(base,commit);
    assert.equal(result.staticLanding,'OK');
    assert.equal(result.privacy,'OK');
    assert.equal(result.accountDeletion,'OK');
    assert.equal(result.adminQueue,'protected');
    for(const p of ['/index.html','/privacy.html','/account-deletion.html'])
      assert.equal(calls.find(c=>c.path===p).accept,'text/html');
  }finally{global.fetch=original}
});
test('rejects missing policy pages, accessible admin queue and wrong commit',async()=>{
  const original=global.fetch;
  try{
    fixture({'/privacy.html':()=>new Response(null,{status:401})});
    await assert.rejects(smoke(base,commit),/HTTP 401 at \/privacy.html/);
    fixture({'/api/admin/account-deletion-requests':()=>Response.json([])});
    await assert.rejects(smoke(base,commit),/Unexpected anonymous deletion queue HTTP 200/);
    fixture();
    await assert.rejects(smoke(base,'b'.repeat(40)),/does not match expected/);
  }finally{global.fetch=original}
});
