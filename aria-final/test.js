const assert=require('assert'),{runTool,newCall}=require('./server');
const s=newCall(),c=id=>runTool(s,'cancel_order',{order_id:id});
assert(c('ORD-103').error,'unverified');
assert(runTool(s,'get_order_details',{order_id:'103',phone_last4:'0000'}).error,'wrong phone');
assert(runTool(s,'get_order_details',{}).error,'missing input');
runTool(s,'get_order_details',{order_id:'103',phone_last4:'1177'});
s.turn=1;s.said='cancel it';assert(c('103').needs_confirmation);
assert(c('103').needs_confirmation,'same turn cannot confirm');
s.turn=2;s.said='no, wait';assert(c('103').needs_confirmation);
s.turn=3;s.said='haan kar do';assert(c('103').cancelled);
assert(c('103').error,'already cancelled');
runTool(s,'get_order_details',{order_id:'101',phone_last4:'4321'});assert(c('101').error,'not Processing');
for(const [said,ok] of [['yes',true],['yes, cancel my order ORD-103',true],['haan ji',true],['हाँ कर दो',true],['ok what about my refund?',false],['ji ek minute, kitna paisa milega?',false],['sure, but first tell me the price',false],['no',false]]){
  const t=newCall();runTool(t,'get_order_details',{order_id:'105',phone_last4:'7345'});
  // fresh module state: ORD-103 was cancelled above, so reset through a new copy
  delete require.cache[require.resolve('./server')];
  const m=require('./server'),u=m.newCall();m.runTool(u,'get_order_details',{order_id:'103',phone_last4:'1177'});
  u.turn=1;m.runTool(u,'cancel_order',{order_id:'103'});u.turn=2;u.said=said;
  assert.strictEqual(!!m.runTool(u,'cancel_order',{order_id:'103'}).cancelled,ok,said);
}
console.log('All rule tests passed');
