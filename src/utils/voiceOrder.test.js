import test from 'node:test';
import assert from 'node:assert/strict';
import {matchVoiceOrder,parseVoiceOrder} from './voiceOrder.js';

test('keeps leading zeros and accepts English, Tamil, and digit transcripts',()=>{
 assert.deepEqual(parseVoiceOrder('Product code zero zero one, quantity ten.'),{code:'001',quantity:10});
 assert.deepEqual(parseVoiceOrder('பொருள் குறியீடு பூஜ்ஜியம் பூஜ்ஜியம் ஒன்று, எண்ணிக்கை பத்து.'),{code:'001',quantity:10});
 assert.deepEqual(parseVoiceOrder('கோடு ௧௩௬௬ அளவு இருபத்தி ஐந்து'),{code:'1366',quantity:25});
 assert.deepEqual(parseVoiceOrder('Order code number 1 product quantity 10'),{code:'001',quantity:10});
});

test('rejects ambiguous, negative, decimal, and multi-line orders',()=>{
 for(const transcript of ['001 10','code 001 quantity -10','code 001 quantity 1.5',
  'code 001 quantity zero','code 001 quantity 2 code 002 quantity 4','code 000 quantity 3']){
  assert.equal(parseVoiceOrder(transcript),null,transcript);
 }
});

test('only resolves a unique code already available in the outlet catalogue',()=>{
 const product={value:'product-id',productCode:'001',label:'Mattress'};
 assert.deepEqual(matchVoiceOrder('code 001 quantity 10',[product]),{code:'001',quantity:10,product});
 assert.ok(matchVoiceOrder('code 001 quantity 10',[]).error);
 assert.ok(matchVoiceOrder('code 001 quantity 10',[product,{...product,value:'another-id'}]).error);
});
