import {sanitizeName,analyseName} from './src/identity.js';
import test from 'node:test';
import assert from 'node:assert/strict';
test('vehicle name and display bounds',()=>{
  assert.equal(sanitizeName(), '雨燕号');
  assert.equal(sanitizeName('　   '),'雨燕号');
  assert.equal(sanitizeName(' 探索  07 '),'探索 07');
  assert.equal(sanitizeName('A\u202eB\0C'),'ABC');
  assert.equal(sanitizeName('e\u0301'),'é');
  assert.equal(sanitizeName('茶杯🚀'.repeat(5)),'茶杯🚀'.repeat(4));
  assert.equal(analyseName('🦊🏁‍🌈').length>=2,true);
  assert.equal(sanitizeName('A'.repeat(15)), 'A'.repeat(12));
  assert.equal(analyseName('a'.repeat(13)).tooLong,true);
  assert.equal(analyseName('  两个 ').length,2);
  assert.equal(sanitizeName('<b>风</b>').includes('<'),false);
});
