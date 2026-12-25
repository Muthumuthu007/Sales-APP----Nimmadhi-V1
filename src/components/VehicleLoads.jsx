import { newestFirst } from '../utils/newestFirst';
import OtherSourceAssignments from './OtherSourceAssignments';
import VehicleLoadQR from './VehicleLoadQR';
import {OrderContentsColumns} from './OrderContentsColumn';
import React,{useCallback,useEffect,useRef,useState} from 'react';
import api from '../api/axios';
import { fetchGodowns, fetchOutlets } from '../api/manager';
import { outletLabel } from '../utils/outlets';
import {Button} from './ui/Button';
import {Input} from './ui/Input';
import {Card,CardHeader,CardContent} from './ui/Card';
import {Modal} from './ui/Modal';
import './VehicleLoads.css';

export default function VehicleLoads({creating=false,history=false,onChanged}){
 const [data,setData]=useState({plans:[],loads:[]}),[selected,setSelected]=useState([]),[vehicle,setVehicle]=useState(''),[driver,setDriver]=useState(''),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[confirmation,setConfirmation]=useState(null);
 const [qrLoad,setQrLoad]=useState(null),[qrBusy,setQrBusy]=useState(false);
 const [outlets, setOutlets] = useState([]);
 const [godowns, setGodowns] = useState([]);
 const requestId=useRef(null);
 useEffect(() => {
  let active = true;
  fetchOutlets().then(result => {
   if (active) setOutlets(result?.outlets || []);
  }).catch(() => {
   if (active) setOutlets([]);
  });
  fetchGodowns().then(result => {
   if (active) setGodowns(result?.godowns || []);
  }).catch(() => {
   if (active) setGodowns([]);
  });
  return () => { active = false; };
 }, []);
 const load=useCallback(async()=>{setLoading(true);try{const result=await api.get('/vehicle-loads',{timeout:120000});setData(result);setSelected(current=>current.filter(id=>(result.plans || []).some(plan=>identity(plan)===id)));setError('');}catch(err){setError(err.response?.data?.error || err.message || 'Unable to load vehicle loads.');}finally{setLoading(false);}},[]);
 useEffect(()=>{load();},[load]);
 const identity=plan=>`${plan.orderId}|${plan.loadPlanId}`;
 const chosen=data.plans.filter(plan=>selected.includes(identity(plan)));
 const total=chosen.reduce((sum,plan)=>sum+Number(plan.quantity),0);
 const accessoryTotal=chosen.every(plan=>plan.accessoryQuantity!=null)
  ? chosen.reduce((sum,plan)=>sum+plan.accessoryQuantity,0) : null;
 const toggle=plan=>{requestId.current=null;const id=identity(plan);setSelected(current=>current.includes(id)?current.filter(value=>value!==id):[...current,id]);};
 const create=async()=>{
  if(!chosen.length)return;setBusy(true);setError('');setMessage('');requestId.current ||= crypto.randomUUID();
  try{const result=await api.post('/vehicle-loads',{requestId:requestId.current,plans:chosen.map(({orderId,loadPlanId})=>({orderId,loadPlanId})),vehicleNumber:vehicle,driverName:driver},{timeout:120000});setMessage(`${result.load.loadNumber} created · ${result.load.quantity} pieces. Open Dispatch Plans to dispatch this load.`);setSelected([]);setVehicle('');setDriver('');requestId.current=null;await load();}catch(err){setError(err.response?.data?.error || 'Unable to confirm the save. Retry with the same selection or refresh to check saved loads.');}finally{setBusy(false);}
 };
 const act=async()=>{if(!confirmation)return;setBusy(true);setError('');try{const {load:row,action,line}=confirmation;const result=await api.post(`/vehicle-loads/${row.loadId}/${action}`,line ? {lineKey: lineIdentity(line)} : {},{timeout:120000});setMessage(result.message);setConfirmation(null);await load();onChanged?.();}catch(err){const message=err.response?.data?.error || 'Unable to confirm this action. Refresh and retry.';await load();setConfirmation(null);setError(message);}finally{setBusy(false);}};
 const [editing, setEditing] = useState(null);
 const [editError, setEditError] = useState('');
 const openEdit = (row) => {
  setEditError('');
  setEditing({
   load: row, plans: row.plans.map(plan => ({ ...plan, lineIds: plan.items.map(item => item.lineId) })),
   vehicleNumber: row.vehicleNumber || '', driverName: row.driverName || '',
  });
 };
 const saveEdit = async event => {
  event.preventDefault();
  if (busy || !editing.plans.length) return;
  setBusy(true);
  setEditError('');
  try {
   const { load: row, plans, vehicleNumber, driverName } = editing;
   const result = await api.post(`/vehicle-loads/${encodeURIComponent(row.loadId)}/edit`, {
    plans: plans.map(({ orderId, loadPlanId, lineIds }) => ({ orderId, loadPlanId, lineIds })),
    vehicleNumber, driverName, updatedAt: row.updatedAt ?? null,
   }, { timeout: 120000 });
   setEditing(null);
   setMessage(result.message);
   await load();
  } catch (err) {
   setEditError(err.response?.data?.error || 'Unable to save changes. Refresh the load and try again.');
  } finally {
   setBusy(false);
  }
 };
 const [exportingLoadId, setExportingLoadId] = useState(null);
 const downloadExcel = async (row) => {
  setExportingLoadId(row.loadId);
  setError('');
  try {
   const file = await api.get(`/vehicle-loads/${encodeURIComponent(row.loadId)}/excel`, { responseType: 'blob' });
   const url = URL.createObjectURL(file);
   const link = document.createElement('a');
   link.href = url;
   link.download = `${row.loadNumber}.xlsx`;
   link.click();
   setTimeout(() => URL.revokeObjectURL(url), 1000);
  } catch {
   setError(`Unable to download Excel for ${row.loadNumber}. Please try again.`);
  } finally {
   setExportingLoadId(null);
  }
 };
 const lineIdentity = item => `${item.PK}|${item.SK}`;
 const isManuallyDispatched = (row, item) => row.manualDispatchedLines?.includes(lineIdentity(item));
 const remainingQuantity = row => row.plans.flatMap(plan => plan.items)
  .reduce((sum, item) => sum + (isManuallyDispatched(row, item) ? 0 : Number(item.quantity)), 0);
 const details = (row, showActions = false) => <div className="vehicle-load-plans">
  {row.plans.map(plan => <details key={identity(plan)} open>
   <summary>Order {plan.orderNumber || plan.orderId} · Plan {plan.planNumber || plan.loadPlanId} · {outletLabel(plan.outletId, outlets)}</summary>
   <OrderContentsColumns items={plan.items} assignedOnly />
   {showActions && row.status === 'READY' && !row.qrScannedCount && <ul className="vehicle-load-product-actions">
    {plan.items.map(item => <li key={lineIdentity(item)}>
     <span>{item.productName || item.productId} · {item.quantity} pieces</span>
     {isManuallyDispatched(row, item) ? <strong>Dispatched</strong> :
      <Button writeAction size="sm" variant="secondary" disabled={busy}
       onClick={() => setConfirmation({load: row, action: 'dispatch', line: item})}>Dispatch product</Button>}
    </li>)}
   </ul>}
   <OtherSourceAssignments items={plan.godownAssignments} source="Godown" outlets={outlets} godowns={godowns} />
  </details>)}
 </div>;
 const loads=data.loads.filter(row=>history?row.status==='DISPATCHED':row.status==='READY'||row.status==='DISPATCHING'||row.qrSyncPending);
 return <section className="vehicle-loads">
 <Card><CardHeader title={creating?'Create Load':history?'Dispatched vehicle loads':'Vehicle loads awaiting dispatch'} action={<Button variant="secondary" onClick={load} disabled={loading||busy}>Refresh</Button>}/><CardContent>
 <p>{creating?'Select whole factory-assigned plans travelling in the same vehicle. The admin decides vehicle capacity. Godown assignments stay separate.':history?'Each load retains its orders, products and dispatch history.':'Dispatch individual product lines or dispatch all remaining products together.'}</p>
 {error&&<p role="alert" className="vehicle-load-error">{error}</p>}{message&&<p role="status">{message}</p>}
 {loading?<p role="status">Loading vehicle loads…</p>:<>
 {creating&&<><div className="vehicle-load-form"><Input label="Vehicle number (optional)" value={vehicle} maxLength={80} disabled={busy} onChange={e=>{requestId.current=null;setVehicle(e.target.value);}}/><Input label="Driver name (optional)" value={driver} maxLength={150} disabled={busy} onChange={e=>{requestId.current=null;setDriver(e.target.value);}}/></div>
 <div className="vehicle-load-selection">{newestFirst(data.plans, 'createdAt').map(plan=><article key={identity(plan)}><label><input type="checkbox" checked={selected.includes(identity(plan))} disabled={busy} onChange={()=>toggle(plan)}/><span><strong>{plan.planNumber}</strong> · Order {plan.orderNumber}<small>{outletLabel(plan.outletId, outlets)} · {plan.quantity} factory pieces · {plan.accessoryQuantity == null ? 'Accessory count unavailable' : `${plan.accessoryQuantity} accessories included`}</small></span></label><details><summary>Products in this plan</summary><OrderContentsColumns items={plan.items} assignedOnly/><OtherSourceAssignments items={plan.godownAssignments} source="Godown" outlets={outlets} godowns={godowns}/></details></article>)}</div>
 {!data.plans.length&&<p>No unassigned factory plans are waiting for a vehicle load.</p>}
 <div className="vehicle-load-total"><strong>{chosen.length} plans selected · {total} factory pieces · {accessoryTotal == null ? 'Accessory count unavailable' : `${accessoryTotal} accessories included`}</strong><Button writeAction disabled={busy||!chosen.length} onClick={create}>{busy?'Saving…':'Create load'}</Button></div>
 <h3>Loads ready for dispatch</h3></>}
 {!loads.length&&<p>No {history?'dispatched':'ready'} vehicle loads.</p>}
 <div className="vehicle-load-cards">{newestFirst(loads, ...(history ? ['dispatchedAt', 'createdAt'] : ['createdAt'])).map(row=><article className="vehicle-load-card" key={row.loadId}><header><div><h3>{row.loadNumber}</h3><span>{row.plans.length} plans · {row.quantity} pieces · {row.status}</span><p>{row.vehicleNumber || 'Vehicle not recorded'}{row.driverName&&` · ${row.driverName}`}</p>{row.dispatchedAt&&<small>Dispatched {new Date(row.dispatchedAt).toLocaleString('en-IN')} by {row.dispatchedBy}</small>}</div><div className="vehicle-load-dispatch-options"><Button type="button" variant="secondary" disabled={Boolean(exportingLoadId)} onClick={() => downloadExcel(row)}>{exportingLoadId === row.loadId ? 'Preparing Excel…' : 'Download Excel'}</Button>{!creating&&!history&&<><Button writeAction variant="secondary" onClick={()=>setConfirmation({load:row,action:row.status==='CANCELLED'?'cancel':'dispatch'})} disabled={busy}>{row.qrSyncPending?'Finish QR synchronization':row.status==='DISPATCHING'?'Resume dispatch':'Dispatch manually'}</Button>{row.status==='READY'&&!row.manualDispatchedLines?.length&&<Button writeAction onClick={()=>setQrLoad(row)} disabled={busy}>Scan QR · {row.qrScannedCount || 0}/{row.quantity}</Button>}</>}{creating&&row.status==='READY'&&!row.manualDispatchedLines?.length&&<Button writeAction variant="secondary" onClick={()=>openEdit(row)} disabled={busy}>Edit Load</Button>}{creating&&row.status==='READY'&&!row.manualDispatchedLines?.length&&<Button writeAction variant="secondary" onClick={()=>setConfirmation({load:row,action:'cancel'})} disabled={busy}>Cancel load</Button>}</div></header>{details(row, !creating && !history)}</article>)}</div>
 </>}
 </CardContent></Card>
 <Modal isOpen={Boolean(editing)} onClose={() => !busy && setEditing(null)}
   title={editing ? `Edit ${editing.load.loadNumber}` : ''}>
  {editing && <form onSubmit={saveEdit}>
   <div className="vehicle-load-form">
    <Input label="Vehicle number (optional)" value={editing.vehicleNumber} maxLength={80} disabled={busy}
      onChange={event => setEditing({ ...editing, vehicleNumber: event.target.value })} />
    <Input label="Driver name (optional)" value={editing.driverName} maxLength={150} disabled={busy}
      onChange={event => setEditing({ ...editing, driverName: event.target.value })} />
   </div>
   <h3>Products in this load</h3>
   <p>Select products to add them to this load. Clear a selection to return the product to the dispatch queue.</p>
   {editing.load.qrScannedCount > 0 && <p>Remove the saved QR scans before changing products.</p>}
   <div className="vehicle-load-selection">
    {[...editing.load.plans, ...data.plans].map(plan => {
     const planKey = identity(plan);
     const current = editing.plans.find(selectedPlan => identity(selectedPlan) === planKey);
     const items = [...plan.items, ...(plan.availableFactoryItems || [])];
     return <article key={planKey}>
      <strong>{plan.planNumber || plan.loadPlanId} · {outletLabel(plan.outletId, outlets)}</strong>
      {items.map(item => {
       const checked = current?.lineIds.includes(item.lineId) ?? false;
       return <label key={item.lineId}>
        <input type="checkbox" checked={checked} disabled={busy || editing.load.qrScannedCount > 0}
          onChange={() => {
           const lineIds = checked ? current.lineIds.filter(id => id !== item.lineId)
            : [...(current?.lineIds || []), item.lineId];
           const otherPlans = editing.plans.filter(selectedPlan => identity(selectedPlan) !== planKey);
           setEditing({ ...editing, plans: lineIds.length ? [...otherPlans, { ...plan, lineIds }] : otherPlans });
          }} />
        <span>{item.productName || item.productId} × {item.quantity}{item.isFree ? ' · Complimentary' : ''}</span>
       </label>;
      })}
     </article>;
    })}
   </div>
   {editError && <p role="alert" className="vehicle-load-error">{editError}</p>}
   <div className="vehicle-load-total">
    <Button type="button" variant="secondary" disabled={busy} onClick={() => setEditing(null)}>Close</Button>
    <Button type="submit" writeAction disabled={busy || !editing.plans.length}>{busy ? 'Saving…' : 'Save load'}</Button>
   </div>
  </form>}
 </Modal>
 <Modal className="vehicle-qr-dialog" isOpen={Boolean(qrLoad)} onClose={()=>{if(!qrBusy){setQrLoad(null);load();}}} title={qrLoad?`Scan QR — ${qrLoad.loadNumber}`:''}>{qrLoad&&<VehicleLoadQR load={qrLoad} outlets={outlets} godowns={godowns} onBusyChange={setQrBusy} onDone={()=>{setQrLoad(null);load();onChanged?.();}}/>}</Modal>
 <Modal isOpen={Boolean(confirmation)} onClose={() => !busy && setConfirmation(null)}
  title={confirmation ? `${confirmation.action === 'dispatch' ? 'Manual dispatch' : 'Cancel'} — ${confirmation.load.loadNumber}` : ''}>
  {confirmation && <>
   <p>{confirmation.line
    ? `Dispatch ${confirmation.line.quantity} pieces of ${confirmation.line.productName || confirmation.line.productId}?`
    : confirmation.action === 'cancel' ? 'Cancel this load and release its plans?'
    : confirmation.load.status === 'READY' && !confirmation.load.qrScannedCount
     ? 'Choose Dispatch product next to a product below, or dispatch all remaining products.'
     : `Dispatch all ${remainingQuantity(confirmation.load)} remaining pieces under this load?`}</p>
   {confirmation.action === 'dispatch' && !confirmation.line && confirmation.load.status === 'READY'
    && confirmation.load.qrScannedCount > 0 && <p>Remove saved QR scans before dispatching individual products.</p>}
   {!confirmation.line && details(confirmation.load, confirmation.action === 'dispatch')}
   {error && <p role="alert">{error}</p>}
   <div className="vehicle-load-total">
    <Button variant="secondary" disabled={busy}
     onClick={() => setConfirmation(confirmation.line ? { ...confirmation, line: null } : null)}>Back</Button>
    <Button writeAction disabled={busy} onClick={act}>{busy ? 'Saving…'
     : confirmation.line ? 'Confirm product dispatch'
     : confirmation.action === 'cancel' ? 'Confirm cancellation'
     : confirmation.load.qrSyncPending ? 'Finish QR synchronization'
     : confirmation.load.status === 'DISPATCHING' ? 'Resume dispatch'
     : 'Dispatch all remaining products'}</Button>
   </div>
  </>}
 </Modal>
 </section>;
}
