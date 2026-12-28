import test from 'node:test';
import assert from 'node:assert/strict';
import { createSim } from '../src/sim.js';
import { traveler } from '../src/walk.js';
import { atDesk } from '../src/panel.js';
import { survey } from '../src/chart.js';
import { stations } from '../src/intel.js';

function cabin() {
  const sim=createSim(), {s}=sim, walk=traveler(sim);
  function advance(seconds) {
    for(let i=0;i<Math.round(60*seconds);i++) {
      sim.tick(1/60);
      walk.step(1/60);
    }
  }
  function tap(key) {
    sim.press(key);
    sim.release(key);
  }
  walk.go('radio');
  advance(2);
  assert.equal(atDesk(walk,s),'radio');
  return {sim,s,advance,tap,walk};
}

test('listening reveals only the tuned station and old reports survive power loss',()=>{
  const {sim,s,advance}=cabin();
  assert.deepEqual(survey(s).units,[]);
  sim.use('power');
  advance(.5);
  assert.ok(s.radio&&s.intel.listen>0);
  sim.use('channel',1);
  advance(.8);
  assert.deepEqual(survey(s).units,[]);
  advance(.5);
  const first=stations[s.channel];
  assert.deepEqual(survey(s).units,[first]);
  assert.ok(s.intel.reply.includes(first.name)&&s.intel.reply.includes(first.sector));
  sim.use('channel',-1);
  advance(.5);
  sim.use('power');
  advance(2);
  assert.ok(!s.radio&&!s.intel.listen);
  assert.deepEqual(survey(s).units,[first]);
  sim.use('power');
  advance(1.3);
  const second=stations[s.channel];
  sim.use('channel',1);
  advance(2);
  assert.deepEqual(s.intel.known,[first.id,second.id]);
  assert.deepEqual(survey(s).units,[second,first]);
});

test('commander keys wrap both ways and every channel reports a distinct location',()=>{
  const {s,advance,tap,walk}=cabin();
  assert.ok(walk.enter(4));
  const start=s.channel;
  for(let i=0;i<=start;i++)tap('KeyQ');
  assert.equal(s.channel,9);
  tap('KeyR');
  assert.equal(s.channel,0);
  advance(2);
  assert.deepEqual(s.intel.known,[]);
  tap('KeyE');
  for(let i=0;i<10;i++){
    assert.equal(s.channel,i);
    advance(1.3);
    assert.equal(s.intel.known.length,i+1);
    assert.ok(s.intel.reply.includes(stations[i].name));
    tap('KeyR');
  }
  assert.equal(s.channel,0);
  assert.equal(new Set(survey(s).units.map(u=>[u.x,u.z].join(','))).size,10);
});

test('interrupting a transmission cannot credit another channel or dispatch a stale request',()=>{
  const {sim,s,advance}=cabin();
  sim.use('mic');
  advance(.2);
  assert.ok(s.radio&&s.transmit);
  sim.use('channel');
  advance(.8);
  assert.ok(!s.transmit&&!s.intel.pending);
  assert.deepEqual(s.intel.known,[]);
  sim.use('mic');
  advance(.8);
  assert.deepEqual(s.intel.known,[s.channel]);
  assert.equal(s.intel.support,null);
  sim.use('mic');
  advance(.2);
  sim.use('power');
  advance(2);
  assert.ok(!s.radio&&!s.transmit&&!s.intel.pending);
  assert.equal(s.intel.support,null);
});

test('the first call gets a report, the second dispatches one team to a fixed point',()=>{
  const {sim,s,walk,tap,advance}=cabin();
  assert.ok(walk.enter(4));
  tap('Space');
  tap('Space');
  advance(1);
  assert.deepEqual(s.intel.known,[s.channel]);
  assert.equal(s.intel.support,null);
  tap('Space');
  advance(1);
  const team=s.intel.support;
  assert.ok(team&&!team.arrived&&team.id===s.channel);
  const {tx,tz,eta,x,z}=team;
  assert.ok(Math.hypot(tx-s.x,tz-s.z)>3);
  tap('Space');
  advance(1);
  assert.ok(team.eta<eta&&Math.hypot(team.x-x,team.z-z)>0);
  assert.equal(survey(s).support,team);
  assert.equal(s.field.escort.length,2);
  tap('KeyE');
  walk.leave();
  walk.press('KeyC');
  walk.go('drive');
  advance(2);
  assert.ok(walk.enter(1));
  sim.press('KeyW');
  advance(4);
  sim.release('KeyW');
  walk.leave();
  advance(eta+1);
  assert.ok(!s.radio&&team.arrived&&Math.hypot(s.x-tx,s.z-tz)>12);
  assert.ok(Math.hypot(team.x-tx,team.z-tz)<1e-6);
  assert.equal(survey(s).support,team);
  assert.equal(team.eta,0);
});

test('reset forgets reports, pending transmissions and walking reinforcements',()=>{
  for(const delay of [.2,1]){
    const {s,sim,advance,walk}=cabin();
    sim.use('channel');
    sim.use('mic');
    advance(1);
    sim.use('mic');
    advance(delay);
    assert.ok(s.transmit||s.field.escort.length);
    sim.reset();
    walk.reset();
    advance(5);
    assert.deepEqual([s.radio,s.channel,s.echo,s.transmit],[false,3,0,false]);
    assert.deepEqual(s.intel,createSim().s.intel);
    assert.deepEqual(s.field.escort,[]);
    assert.deepEqual(survey(s).units,[]);
  }
});
