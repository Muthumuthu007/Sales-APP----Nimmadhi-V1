import ProductCode from '../components/ProductCode';
import {ProductMrpContext} from '../context/ProductMrpContext';
import ProductListBlocks from '../components/ProductListBlocks';
import React,{useEffect,useState,useContext} from 'react';
import {Link} from 'react-router-dom';
import api from '../api/axios';
import {businessDate} from '../utils/businessDate';
import {useManagerLocation} from '../context/LocationContext';
import {Card,CardHeader,CardContent} from '../components/ui/Card';
import {Select,Input} from '../components/ui/Input';
import {Button} from '../components/ui/Button';
import {Table} from '../components/ui/Table';
import GroupedStockTable from '../components/GroupedStockTable';
import OutletStockDownload from '../components/OutletStockDownload';
import InvoiceSalesReport from '../components/InvoiceSalesReport';
import './OutletDashboard.css';
const money=value=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR'}).format(Number(value || 0));
export default function OutletDashboard(){
 const {location}=useManagerLocation();
 const [outlets,setOutlets]=useState([]),[outlet,setOutlet]=useState(''),[date,setDate]=useState(businessDate()),[data,setData]=useState(null),[loading,setLoading]=useState(false),[error,setError]=useState(''),[reload,setReload]=useState(0),[tab,setTab]=useState('STOCK');
 useEffect(()=>{let active=true;api.get('/outlets').then(response=>{if(!active)return;const list=(response.outlets || []).filter(row=>row.locationType!=='GODOWN');setOutlets(list);setOutlet(current=>list.some(row=>row.outletId===current)?current:list[0]?.outletId || '');}).catch(()=>{if(active)setError('Unable to load your permitted outlets.');});return()=>{active=false;};},[location]);
 const {catalogue,loading:catalogueLoading,error:catalogueError}=useContext(ProductMrpContext);
 const [invoiceRange,setInvoiceRange]=useState(null),[invoiceType,setInvoiceType]=useState('');
 const [invoiceResult,setInvoiceResult]=useState(null),[invoiceError,setInvoiceError]=useState(null);
 const startDate=invoiceRange?.startDate ?? date;
 const endDate=invoiceRange?.endDate ?? date;
 const hasRange=startDate!==date || endDate!==date;
 const validRange=Boolean(startDate && endDate && startDate<=endDate && endDate<=businessDate());
 const rangeKey=JSON.stringify([outlet,location,startDate,endDate,reload]);
 useEffect(()=>{
  if(tab!=='SALES' || !outlet || !hasRange || !validRange)return;
  let active=true;
  setInvoiceResult(null);setInvoiceError(null);
  api.get(`/manager/outlets/${encodeURIComponent(outlet)}/overview`,{params:{startDate,endDate}})
   .then(result=>{if(active)setInvoiceResult({key:rangeKey,rows:result.sales || []});})
   .catch(err=>{if(active)setInvoiceError({key:rangeKey,message:err.response?.data?.error || 'Unable to load invoices for this date range.'});});
  return()=>{active=false;};
 },[tab,outlet,startDate,endDate,hasRange,validRange,rangeKey]);
 useEffect(()=>{if(!outlet)return;let active=true;async function load(){setLoading(true);setData(null);setError('');try{const response=await api.get(`/manager/outlets/${encodeURIComponent(outlet)}/overview`,{params:{date}});if(active)setData(response);}catch(err){if(active)setError(err.response?.data?.error || 'Unable to load outlet overview.');}finally{if(active)setLoading(false);}}load();return()=>{active=false;};},[outlet,date,reload,location]);
 const metrics=data?.summary;
 const cards=metrics?[['Stock balance',metrics.stockUnits,'Units physically at this outlet'],['Available stock',metrics.availableUnits,`${metrics.reservedUnits} units reserved`],['Stock products',metrics.stockProducts,'Products with positive stock'],['Stock received',metrics.receivedUnits,'Units received on selected date'],['Invoices',metrics.invoices,'Sales invoices on selected date'],['Units sold',metrics.unitsSold,'Includes outlet and factory delivery'],['Billed sales',money(metrics.revenue),'Includes unpaid invoice balances'],['Amount received',money(metrics.amountReceived),'Latest payments on selected-date invoices'],['Pending to receive',money(metrics.pendingAmount),'Balance on selected-date invoices'],['Orders created',metrics.ordersCreated,'Orders placed on selected date']]:[];
 return <div className="outlet-overview"><Card><CardHeader title="Outlet Dashboard" action={<Link to="/outlets">Manage outlets</Link>}/><CardContent><p>Review the selected outlet’s stock and sales activity. Use the Location filter above to narrow the outlet list.</p><div className="outlet-overview-filters"><Select label="Outlet" value={outlet} onChange={event=>setOutlet(event.target.value)} options={outlets.map(row=>({value:row.outletId,label:`${row.outletName || row.outletId} (${row.outletId})`}))}/><Input label="Activity date" type="date" max={businessDate()} value={date} onChange={event=>{if(event.target.value)setDate(event.target.value);}}/><Button disabled={loading || !outlet} onClick={()=>setReload(value=>value+1)}>Refresh overview</Button></div></CardContent></Card>
 {error && <p role="alert">{error}</p>}{loading && <p role="status">Loading outlet activity…</p>}{!loading && !outlet && !error && <p>No outlets are available for this location.</p>}
 {data && <><div><h2>{data.outletName}</h2><p>{data.locationName || 'Location not assigned'} · {data.date}{data.generatedAt && <> · Updated {new Date(data.generatedAt).toLocaleTimeString('en-IN')}</>}</p></div><div className="outlet-overview-metrics">{cards.map(([title,value,hint])=><button type="button" key={title} onClick={()=>setTab(title==='Pending to receive'?'PENDING':title==='Orders created'?'ORDERS':['Invoices','Units sold','Billed sales','Amount received'].includes(title)?'SALES':'STOCK')}><span>{title}</span><strong>{value}</strong><small>{hint}</small></button>)}</div>
 <div className="outlet-overview-tabs" aria-label="Outlet details">{[['STOCK','Stock details'],['SALES','Sales invoices'],['PENDING','Pending payments'],['ORDERS','Orders placed']].map(([id,title])=><Button key={id} variant={id===tab?'primary':'secondary'} onClick={()=>setTab(id)}>{title}</Button>)}</div>
 <Card><CardContent>{tab==='STOCK'?<><p>Latest saved balance on or before {date}. Older balances carry forward; received/out quantities include only movements recorded on this date. Factory-to-customer sales do not reduce outlet stock.</p><OutletStockDownload items={data.stock} outletId={outlet} date={data.date}/><GroupedStockTable catalogue={catalogue} data={data.stock} columns={[{key:'productName',label:'Product'},{key:'closingQty',label:'Closing stock'},{key:'availableQty',label:'Available'},{key:'reservedQty',label:'Reserved'},{key:'receivedQty',label:'Received on date'},{key:'soldQty',label:'Stock out on date'},{key:'stockDate',label:'Last stock date'}]} emptyStateMessage="No stock recorded at this outlet on or before the selected date."/></>:tab==='SALES'?<>
 <div className="outlet-overview-filters">
  <Input label="From date" type="date" max={endDate || businessDate()} value={startDate} onChange={event=>setInvoiceRange({startDate:event.target.value,endDate})}/>
  <Input label="To date" type="date" min={startDate || undefined} max={businessDate()} value={endDate} onChange={event=>setInvoiceRange({startDate,endDate:event.target.value})}/>
  <Select label="Invoice type" value={invoiceType} onChange={event=>setInvoiceType(event.target.value)} options={[
   {value:'',label:'All invoices'},{value:'MATTRESS',label:'Mattress only'},{value:'ACCESSORIES',label:'Accessories only'},
   {value:'MIXED',label:'Mattress and accessories'},{value:'UNCLASSIFIED',label:'Other or unclassified'},
  ]}/>
 </div>
 {!validRange?<p role="alert">Choose a valid invoice date range ending today or earlier.</p>
  :hasRange && invoiceError?.key===rangeKey?<p role="alert">{invoiceError.message}</p>
  :hasRange && invoiceResult?.key!==rangeKey?<p role="status">Loading invoices…</p>
  :invoiceType && catalogueLoading?<p role="status">Loading product groups…</p>
  :invoiceType && catalogueError?<p role="alert">Unable to load product groups for invoice filtering.</p>
  :<InvoiceSalesReport rows={hasRange?invoiceResult.rows:data.sales} invoiceType={invoiceType} catalogue={catalogue} complimentarySummary={offers=>(offers || []).map(offer=>`${offer.freeProductName || offer.freeProductId} × ${offer.freeQuantity}`).join(', ') || '—'}/>}
 </>:tab==='PENDING'?<><p>Outstanding balances on the selected date’s invoices, reflecting payments recorded so far.</p><Table data={data.pendingPayments} columns={[{key:'customerName',label:'Customer',render:row=><div>{row.customerName}<br/>{row.customerPhone}<br/>{row.customerAddress}</div>},{key:'billNo',label:'Invoice',render:row=>row.billNo || row.workOrderNo || row.saleReferenceId || row.saleId},{key:'products',label:'Products',render:row=><div><ProductListBlocks items={row.products} renderItem={(product,index)=><div key={index}>{product.productName}<ProductCode item={product}/> × {product.quantity}</div>}/></div>},{key:'billAmount',label:'Bill',render:row=>money(row.billAmount)},{key:'amountReceived',label:'Received',render:row=>money(row.amountReceived)},{key:'pendingAmount',label:'Pending',render:row=>money(row.pendingAmount)}]} emptyStateMessage="No pending balance for the selected date’s invoices."/></>:<Table data={data.orders} columns={[{key:'displayId',label:'Order',render:row=>row.displayId || row.orderId},{key:'status',label:'Status'},{key:'items',label:'Ordered products',render:row=><div><ProductListBlocks items={row.items || []} renderItem={(item,index)=><div key={index}>{item.productName || item.product_id}<ProductCode item={item}/> × {item.orderedQty || item.quantity}</div>}/></div>},{key:'createdAt',label:'Created',render:row=>new Date(row.createdAt).toLocaleString('en-IN')}]} emptyStateMessage="No orders placed on the selected date."/>}</CardContent></Card></>}
 </div>;
}
