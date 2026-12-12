import ProductCode from '../components/ProductCode';
import {ComplimentaryFor} from '../components/OrderContentsColumn';
import ProductListBlocks from '../components/ProductListBlocks';
import FactoryDeliveryReturns from '../components/FactoryDeliveryReturns';
import {sortFactoryDispatchOrders} from '../utils/factoryDispatchDates';
import {downloadAwaitingDispatchExcel} from '../utils/factoryAwaitingDispatchExcel';
import {factoryProductName} from '../utils/saleProductName';
import {factorySchemeDetails} from '../utils/factoryComplimentary';
import OwnSalesRecords from './OwnSalesRecords';
import AfterSales from './AfterSales';
import ProductMrp from '../components/ProductMrp';
import FactoryPendingPayments from './FactoryPendingPayments';
import React, {useCallback, useEffect, useState} from 'react';
import {Download, Factory, RefreshCw} from 'lucide-react';
import {fetchFactoryManagement, fetchOutlets, dispatchFactoryCustomer} from '../api/manager';
import {Button} from '../components/ui/Button';
import {Card, CardContent, CardHeader} from '../components/ui/Card';
import {Select, Input} from '../components/ui/Input';
import {Modal} from '../components/ui/Modal';
import {Table} from '../components/ui/Table';
import {LoadingState, ErrorState} from '../components/ui/StateContainers';
import FactoryOrderProduct from '../components/FactoryOrderProduct';
import {outletLabel} from '../utils/outlets';



export default function FactoryManagement() {
  const [orders,setOrders]=useState([]), [outlets,setOutlets]=useState([]);
  const [outletId,setOutletId]=useState(''), [tab,setTab]=useState('PENDING');
  const [orderBy,setOrderBy]=useState('DISPATCH_DATE');
  const [sortDirection,setSortDirection]=useState('ASC');
  const [loading,setLoading]=useState(true), [error,setError]=useState('');
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const [selected,setSelected]=useState(null), [quantities,setQuantities]=useState({});
  const [dispatchId,setDispatchId]=useState(''), [saving,setSaving]=useState(false), [dispatchError,setDispatchError]=useState('');
  const load=useCallback(async () => {
    setLoading(true);setError('');
    try {const response=await fetchFactoryManagement(outletId);setOrders(response.orders || []);}
    catch (err) {setOrders([]);setError(err.response?.data?.error || 'Unable to load direct customer orders.');}
    finally {setLoading(false);}
  },[outletId]);
  useEffect(() => {load();},[load]);
  useEffect(() => {fetchOutlets().then(data => setOutlets(data.outlets || [])).catch(() => setOutlets([]));},[]);
  const open = order => {
    setSelected(order);setDispatchError('');setDispatchId(crypto.randomUUID());
    setQuantities(Object.fromEntries((order.dispatchItems || order.items || []).map(item => [item.product_id, '0'])));
  };
  const dispatch = async () => {
    const items = (selected.dispatchItems || selected.items || []).map(item => ({productId:item.product_id,quantity:Number(quantities[item.product_id] || 0)}));
    if (items.some(item => !Number.isInteger(item.quantity) || item.quantity < 0) || !items.some(item => item.quantity > 0)) {setDispatchError('Enter at least one positive whole dispatch quantity.');return;}
    setSaving(true);setDispatchError('');
    try {await dispatchFactoryCustomer(selected.orderId,{outletId:selected.outletId,dispatchId,items:items.filter(item => item.quantity>0)});setSelected(null);await load();}
    catch(err) {setDispatchError(err.response?.data?.error || 'Unable to record dispatch.');}
    finally {setSaving(false);}
  };
  const visibleOrders=sortFactoryDispatchOrders(orders.filter(order=>order.status===tab),orderBy,sortDirection);
  const downloadExcel = async () => {
    setExportError('');
    setExporting(true);
    try {
      await downloadAwaitingDispatchExcel(visibleOrders, outlets);
    } catch {
      setExportError('Unable to download the Excel file. Please try again.');
    } finally {
      setExporting(false);
    }
  };
  const columns=[
    {key:'displayId',label:'Factory customer order',render:row => row.displayId || row.orderId},
    {key:'outletId',label:'Own outlet / Order source',render:row => <>{outletLabel(row.outletId,outlets)}{row.stallId&&<><br/><strong>Order from stall: {row.stallName || row.stallId}</strong></>}</>},
    {key:'customerName',label:'Customer',render:row => <><strong>{row.customerName || 'Not recorded'}</strong><br />{row.customerPhone}<br />{row.customerAddress}</>},
    {key:'createdByName',label:'Sales person'},
    {key:'items',label:'Products',render:row => <div style={{display:'grid',gap:'0.75rem'}}><ProductListBlocks items={(row.dispatchItems || row.items || []).filter(item=>!item.isComplimentary)} renderItem={(item,index) => <div key={index}><FactoryOrderProduct order={row} item={item} compact/><small>Dispatched {item.dispatchedQty || 0} / {item.orderedQty} · Pending {Number(item.orderedQty)-Number(item.dispatchedQty || 0)}</small></div>}/><strong>Total ordered quantity: {(row.dispatchItems || row.items || []).filter(item=>!item.isComplimentary).reduce((sum,item)=>sum+Number(item.orderedQty || 0),0)}</strong></div>},
    {key:'colours',label:'Colour',render:row => <div style={{display:'grid',gap:'.75rem',minWidth:140}}>{(row.dispatchItems || row.items || []).filter(item=>!item.isComplimentary).map((item,index)=>{
      const specs=(row.salesSpecifications || []).filter(spec=>String(spec.productId || spec.product_id || '')===String(item.product_id || item.productId || ''));
      return <div key={index}><small>{factoryProductName(row,item)}</small>{specs.length?specs.map((spec,i)=><div key={i}><strong>{String(spec.colour || '').trim() || 'Not specified'}</strong>{specs.length>1 && <> · Qty: {spec.quantity}{spec.size && <> · {spec.size}</>}</>}</div>):<div>{item.colour || 'Not specified'}</div>}</div>;
    })}</div>},
    {key:'complimentary',label:'Complimentary Items',render:row=>{
      const items=(row.dispatchItems || []).filter(item=>item.isComplimentary);
      const notes=row.unresolvedComplimentary || [];
      const schemes=items.length || notes.length?[]:(row.items || []).flatMap(item=>factorySchemeDetails(row,item));
      return <div style={{display:'grid',gap:'.75rem',minWidth:180}}><ProductListBlocks items={items} renderItem={(item,index)=><div key={index}><strong>{item.productName || item.product_id}<ProductCode item={item}/></strong><ComplimentaryFor item={{...item,parentProductName:factoryProductName(row,(row.items || []).find(parent=>parent.product_id===item.parentProductId) || {productName:item.parentProductId})}}/><div>Qty: {item.orderedQty}</div><small>Dispatched {item.dispatchedQty || 0} · Pending {Number(item.orderedQty)-Number(item.dispatchedQty || 0)}</small></div>}/>{notes.map((note,index)=><div key={`note-${index}`}>{note}<br/><small>Quantity needs confirmation</small></div>)}{schemes.map((entry,index)=><div key={`scheme-${index}`}>{entry.scheme}</div>)}{!items.length && !notes.length && !schemes.length && 'None'}<strong>Total complimentary quantity: {items.reduce((sum,item)=>sum+Number(item.orderedQty || 0),0)}</strong></div>;
    }},
    {key:'dispatchDate',label:'Dispatch date',render:row => row.dispatchDate || 'Not recorded'},
    {key:'status',label:'Status',render:row => ({PENDING:'Awaiting factory dispatch',PARTIALLY_DISPATCHED:'Partially dispatched',DISPATCHED:'Dispatched to customer'})[row.status] || row.status},
    {key:'actions',label:'Action',render:row => <Button variant="secondary" onClick={() => open(row)}>{row.status === 'DISPATCHED' ? 'View details / history' : 'View / Dispatch to customer'}</Button>},
  ];
  return <div style={{display:'grid',gap:'1.5rem'}}>
    <Card><CardHeader title="Factory Management" action={<Button variant="secondary" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</Button>} /><CardContent>
      <p><Factory size={18} /> Own outlet → Factory → Customer</p>
      <p>NIM factory-delivery sales appear here for direct customer dispatch. Outlet stock stays unchanged.</p>
      <Select label="Own outlet" value={outletId} onChange={event => setOutletId(event.target.value)} options={[{value:'',label:'All own outlets'},...outlets.filter(outlet=>String(outlet.outletId).toUpperCase().startsWith('NIM')).map(outlet => ({value:outlet.outletId,label:outletLabel(outlet.outletId,outlets)}))]} />
    </CardContent></Card>
    <div style={{display:'flex',gap:'0.75rem',flexWrap:'wrap'}}>{[['DELIVERY','Delivery & returns'],['PENDING','Awaiting dispatch'],['PARTIALLY_DISPATCHED','Partial dispatch'],['DISPATCHED','Dispatched to customer'],['SALES_RECORDS','Sales Records'],['PAYMENTS','Pending Payments'],['AFTER_SALES','After-sales factory work']].map(([id,label]) => <Button key={id} variant={tab===id ? 'primary':'secondary'} onClick={() => setTab(id)}>{label}{!['PAYMENTS','AFTER_SALES','SALES_RECORDS','DELIVERY'].includes(id) && ` (${orders.filter(order=>order.status===id).length})`}</Button>)}</div>
    {tab==='DELIVERY' ? loading ? <LoadingState message="Loading delivery & returns…"/> : error ? <ErrorState error={error} onRetry={load}/> : <FactoryDeliveryReturns orders={orders} outlets={outlets} onRefresh={load}/> : tab==='SALES_RECORDS' ? <OwnSalesRecords readOnly outletId={outletId} outlets={outlets}/> : tab==='AFTER_SALES' ? <AfterSales factoryMode /> : tab==='PAYMENTS' ? <FactoryPendingPayments readOnly /> : loading ? <LoadingState message="Loading direct customer orders…" /> : error ? <ErrorState error={error} onRetry={load} /> : <Card><CardContent><div style={{display:'flex',alignItems:'end',gap:'1rem',flexWrap:'wrap',marginBottom:'1rem'}}><Select label="Order by" value={orderBy} onChange={event=>setOrderBy(event.target.value)} options={[{value:'DISPATCH_DATE',label:'Dispatch date'},{value:'ORDER_ID',label:'Order ID'},{value:'CREATED_DATE',label:'Created date'}]}/><Select label="Sort direction" value={sortDirection} onChange={event=>setSortDirection(event.target.value)} options={[{value:'ASC',label:'Ascending — first in first'},{value:'DESC',label:'Descending — last in first'}]}/><span>{visibleOrders.length} {visibleOrders.length===1?'order':'orders'} · {orderBy==='ORDER_ID'?(sortDirection==='DESC'?'Order ID: highest first':'Order ID: lowest first'):orderBy==='CREATED_DATE'?(sortDirection==='DESC'?'Created date: latest first; undated orders last':'Created date: earliest first; undated orders last'):(sortDirection==='DESC'?'Dispatch date: latest first; undated orders last':'Dispatch date: earliest first; undated orders last')}</span>
      {tab === 'PENDING' && <Button variant="secondary" onClick={downloadExcel} disabled={exporting || !visibleOrders.length}><Download size={16} />{exporting ? 'Preparing Excel…' : 'Download Excel'}</Button>}
    </div>
    {tab === 'PENDING' && exportError && <p role="alert">{exportError}</p>}
    <Table columns={columns} data={visibleOrders} emptyStateMessage="No direct customer orders in this stage."/></CardContent></Card>}
    <Modal isOpen={Boolean(selected)} onClose={() => !saving && setSelected(null)} title={`Factory → Customer · ${selected?.displayId || ''}`}>
      {selected && <div style={{display:'grid',gap:'1rem'}}>
        <strong>{selected.customerName} · {selected.customerPhone}</strong><p>{selected.customerAddress}</p>
        {selected.stallId&&<p><strong>Order from stall: {selected.stallName || selected.stallId}</strong></p>}
        <p>Outlet: {outletLabel(selected.outletId,outlets)} · Dispatch date: {selected.dispatchDate}</p>
        <p>Enter only the quantities leaving now. Leave other items at zero; they remain pending.</p>
        {selected.unresolvedComplimentary?.length>0 && <p role="alert">Some saved scheme notes do not specify item quantities: {selected.unresolvedComplimentary.join('; ')}. These need confirmation before this order can be marked complete.</p>}
        <ProductListBlocks items={selected.dispatchItems || selected.items || []} renderItem={item => <div key={item.product_id}><FactoryOrderProduct order={selected} item={item}/><p>Ordered {item.orderedQty} · Dispatched {item.dispatchedQty || 0} · Remaining {Number(item.orderedQty)-Number(item.dispatchedQty || 0)}</p>{selected.status !== 'DISPATCHED' && Number(item.orderedQty)>Number(item.dispatchedQty || 0) && <Input label="Quantity to dispatch to customer now" type="number" min="0" step="1" max={Number(item.orderedQty)-Number(item.dispatchedQty || 0)} value={quantities[item.product_id] || '0'} onChange={e=>setQuantities({...quantities,[item.product_id]:e.target.value})} disabled={saving} />}</div>}/>
        {dispatchError && <p role="alert">{dispatchError}</p>}
        {selected.status !== 'DISPATCHED' && <Button writeAction onClick={dispatch} disabled={saving}>{saving ? 'Recording…':'Confirm factory dispatch to customer'}</Button>}
        <h4>Dispatch history</h4>
        {(selected.dispatchHistory || []).map(event=><div key={event.dispatchId}><strong>{event.dispatchId}</strong><br />{event.dispatchedAt} · {event.dispatchedBy}<br />{<ProductListBlocks items={event.itemDetails || event.items} renderItem={(item,index)=><div key={index}>{item.isComplimentary?'Complimentary · ':''}{item.productName || factoryProductName(selected,(selected.dispatchItems || selected.items || []).find(product=>product.product_id===item.productId) || {productId:item.productId,productName:item.productId})}: {item.quantity}<ProductMrp item={item}/></div>}/>}</div>)}
      </div>}
    </Modal>
  </div>;
}
