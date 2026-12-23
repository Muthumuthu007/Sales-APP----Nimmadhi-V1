import GodownCustody from '../components/GodownCustody';
import GroupedProductPicker from '../components/GroupedProductPicker';
import {ProductMrpContext} from '../context/ProductMrpContext';
import {mappedMrp,mrpText} from '../utils/productMrp';
import GodownQuantityStock from '../components/GodownQuantityStock';
import api from '../api/axios';
import React, { useContext, useEffect, useState } from 'react';
import { PackageCheck, Warehouse } from 'lucide-react';
import { AuthContext } from '../context/AuthContext';
import { dispatchGodownUnit, fetchGodownFulfillments, receiveGodownUnit } from '../api/manager';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Table } from '../components/ui/Table';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { LoadingState, ErrorState } from '../components/ui/StateContainers';

export default function GodownView() {
 const {prices}=useContext(ProductMrpContext);
  const { outletId, outletName } = useContext(AuthContext);
  const [stockRevision,setStockRevision]=useState(0);
  const [custodyRevision,setCustodyRevision]=useState(0);
  const [stock, setStock] = useState([]); const [loading, setLoading] = useState(true); const [error, setError] = useState(''); const [unitId, setUnitId] = useState(''); const [notice, setNotice] = useState(''); const [fulfillments, setFulfillments] = useState([]); const [lineKey, setLineKey] = useState('');
  const load = async () => { setLoading(true); setError(''); try { const [stockResponse, fulfillmentResponse] = await Promise.all([api.get('/godown/quantity-stock'), fetchGodownFulfillments()]); setStock(stockResponse.stock || []); setFulfillments(fulfillmentResponse.fulfillments || []); } catch (err) { setError(err.response?.data?.error || 'Unable to load godown stock.'); } finally { setLoading(false); } };
  useEffect(() => { if (outletId) load(); }, [outletId]);
  const receive = async (event) => { event.preventDefault(); if (!unitId.trim()) return; setError(''); setNotice(''); try { await receiveGodownUnit(unitId); setUnitId(''); setNotice('QR unit received into godown stock.'); await load(); } catch (err) { setError(err.response?.data?.error || 'Unable to receive this QR unit.'); } };
  const dispatch = async (event) => { event.preventDefault(); const line = fulfillments.find((item) => `${item.orderId}|${item.loadPlanId}|${item.lineId}` === lineKey); if (!line || !unitId.trim()) return; setError(''); setNotice(''); try { const result = await dispatchGodownUnit(line, unitId); setUnitId(''); setNotice(result.loadPlanDispatched ? 'Unit dispatched. All sources are complete; the load plan is dispatched.' : `Unit dispatched to ${result.destinationOutletId}.`); await load(); } catch (err) { setError(err.response?.data?.error || 'Unable to dispatch this QR unit.'); } };
  return <main className="outlet-view"><section className="outlet-hero"><Warehouse size={28} /><div><h2>{outletName || outletId} — Godown</h2><p>Receive factory QR units and dispatch manager-assigned stock to outlets.</p></div></section>{notice && <div className="outlets-alert outlets-alert-success">{notice}</div>}<GodownCustody showHoldings={false} onSaved={()=>setCustodyRevision(value=>value+1)}/><GodownQuantityStock direction="IN" refreshKey={stockRevision} onSaved={()=>{setStockRevision(value=>value+1);load();}} /><GodownQuantityStock direction="OUT" refreshKey={stockRevision} onSaved={()=>{setStockRevision(value=>value+1);load();}} /><Card><CardHeader title="Receive QR unit from factory" /><CardContent><form onSubmit={receive} style={{ display: 'flex', gap: '1rem', alignItems: 'end' }}><Input label="QR unit ID" value={unitId} onChange={(event) => setUnitId(event.target.value)} placeholder="Scan or paste QR unit ID" /><Button type="submit">Receive into godown</Button></form></CardContent></Card><Card><CardHeader title="Dispatch assigned unit to outlet" /><CardContent><form onSubmit={dispatch} style={{ display: 'flex', gap: '1rem', alignItems: 'end', flexWrap: 'wrap' }}><GroupedProductPicker label="Assigned product" value={lineKey} onChange={setLineKey} searchAll options={fulfillments.map(line=>({...line,productId:line.productId || line.product_id,value:`${line.orderId}|${line.loadPlanId}|${line.lineId}`,label:`${line.productName} · MRP ${mrpText(mappedMrp(line,prices))} — ${line.dispatchedQty}/${line.quantity} to ${line.destinationOutletId}`}))}/><Input label="QR unit ID" value={unitId} onChange={(event) => setUnitId(event.target.value)} placeholder="Scan the physical unit" /><Button type="submit">Dispatch to outlet</Button></form></CardContent></Card><Card><CardHeader title="Godown stock" action={<PackageCheck size={20} />} /><CardContent>{loading ? <LoadingState /> : error ? <ErrorState error={error} onRetry={load} /> : <Table columns={[{ key: 'productName', label: 'Product' }, { key: 'closingQty', label: 'In stock', align: 'center' }, { key: 'reservedQty', label: 'Reserved', align: 'center' }, { key: 'availableQty', label: 'Available', align: 'center' }]} data={stock} emptyStateMessage="No QR units have been received at this godown yet." />}</CardContent></Card><GodownCustody stockView refreshKey={custodyRevision} onSaved={()=>{setCustodyRevision(value=>value+1);load();}}/></main>;
}
