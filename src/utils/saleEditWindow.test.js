import test from 'node:test';import assert from 'node:assert/strict';import {saleEditAccess} from './saleEditWindow.js';
test('locks exactly at 24 hours even when an editor is already open',()=>{
 const invoice={canEdit:true,editExpiresAt:'2026-11-29T10:00:00Z'};const end=Date.parse(invoice.editExpiresAt);
 assert.equal(saleEditAccess(invoice,end-1).allowed,true);assert.equal(saleEditAccess(invoice,end).allowed,false);assert.match(saleEditAccess(invoice,end+1).reason,/24-hour/);
});
test('server restrictions remain authoritative and missing deadlines fail closed',()=>{
 assert.equal(saleEditAccess({canEdit:false,editBlockedReason:'Already dispatched'}).reason,'Already dispatched');assert.equal(saleEditAccess({canEdit:true}).allowed,false);
});
