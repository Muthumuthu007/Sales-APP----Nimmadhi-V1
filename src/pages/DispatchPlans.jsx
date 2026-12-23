import './LoadPlans.css';
import OrderProduct from '../components/OrderProduct';
import { allocationPayload } from '../utils/loadPlanAllocations';
import { newestFirst } from '../utils/newestFirst';
import OtherSourceAssignments from '../components/OtherSourceAssignments';
import ProductCode from '../components/ProductCode';
import {dispatchGroups,dispatchGroupLabel} from '../utils/dispatchGroups';
import ProductMrp from '../components/ProductMrp';
import VehicleLoads from '../components/VehicleLoads';
import {customProductName} from '../utils/saleProductName';
import api from '../api/axios';
import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, MapPin, RefreshCw, Truck } from 'lucide-react';
import { fetchDispatchPlans, fetchGodowns, fetchOutlets, manuallyDispatchFulfillment } from '../api/manager';
import { isDirectOutletPlan, outletLabel } from '../utils/outlets';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Modal } from '../components/ui/Modal';
import { Input, Select } from '../components/ui/Input';
import { ErrorState, LoadingState } from '../components/ui/StateContainers';
import './DispatchPlans.css';
import UndoPlanButton from '../components/UndoPlanButton';

const sourceLabel = (line, godowns) => {
  if (line.sourceType === 'FACTORY') return 'Factory';
  const godown = godowns.find((item) => item.godownId === line.sourceLocationId);
  return godown ? `${godown.godownName || godown.godownId} (${godown.godownId})` : line.sourceLocationId || 'Godown';
};

export default function DispatchPlans({ pendingOnly = false, outletFilter = '', godownMode = false }) {
  const [showCompleted, setShowCompleted] = useState(false);
  const [sourceType, setSourceType] = useState('ALL');
  const [godownId, setGodownId] = useState('ALL');
  const [godowns, setGodowns] = useState([]);
  const [outlets, setOutlets] = useState([]);
  const [lines, setLines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedLine, setSelectedLine] = useState(null);
  const [dispatching, setDispatching] = useState(false);
  const [dispatchError, setDispatchError] = useState('');
  const [dispatchQuantity, setDispatchQuantity] = useState('');

  const [directPlans, setDirectPlans] = useState([]);
  const [directListError, setDirectListError] = useState('');
  const [directPlan, setDirectPlan] = useState(null);
  const [directData, setDirectData] = useState(null);
  const [directBusy, setDirectBusy] = useState(false);
  const [directError, setDirectError] = useState('');

  const loadDirect = async (plan) => {
    setDirectBusy(true);
    setDirectError('');
    try {
      setDirectData(await api.get(`/dispatch-plans/nim/${encodeURIComponent(plan.loadPlanId)}/fulfillment`, { params: { orderId: plan.orderId } }));
    } catch (err) {
      setDirectError(err.response?.data?.error || 'Unable to load the dispatch items.');
    } finally {
      setDirectBusy(false);
    }
  };

  const updateDirect = async (line) => {
    setDirectBusy(true);
    setDirectError('');
    try {
      const { loadPlanId, orderId } = directPlan;
      if (line) {
        await api.post(`/dispatch-plans/nim/${encodeURIComponent(loadPlanId)}/direct-dispatch/${encodeURIComponent(orderId)}/${encodeURIComponent(line.lineId)}`, {
          quantity: Number(line.quantity) - Number(line.dispatchedQty || 0),
        });
      } else {
        const items = (directData.items || []).map(item => ({
          ...item, productId: item.productId || item.product_id, quantity: Number(item.quantity),
        })).filter(item => item.productId && item.quantity > 0);
        const rows = items.map(item => ({ ...item, sourceType: 'FACTORY' }));
        const { allocations, error: assignmentError } = allocationPayload(items, rows);
        if (assignmentError || !allocations?.length) throw new Error(assignmentError || 'No approved products to assign.');
        await api.post(`/dispatch-plans/nim/${encodeURIComponent(loadPlanId)}/fulfillment`, { orderId, allocations });
      }
      await loadDirect(directPlan);
      await load();
    } catch (err) {
      setDirectError(err.response?.data?.error || err.message || 'Unable to update dispatch.');
    } finally {
      setDirectBusy(false);
    }
  };

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const response = godownMode ? await api.get('/godown/assigned-dispatch', {params: {includeDispatched: showCompleted}}) : await fetchDispatchPlans({ sourceType, godownId: sourceType === 'GODOWN' && godownId !== 'ALL' ? godownId : '', pendingOnly, includeDispatched: showCompleted });
      setLines(response?.dispatchPlans || []);
      if (!godownMode && !pendingOnly && !showCompleted) {
        setDirectListError('');
        try {
          const { loadPlans = [] } = await api.get('/dispatch-plans/nim');
          setDirectPlans(loadPlans);
        } catch {
          setDirectPlans([]);
          setDirectListError('Unable to load direct NIM dispatches.');
        }
      }

    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to load dispatch plans.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { if (godownMode) return; fetchGodowns().then((data) => setGodowns(data?.godowns || [])).catch(() => setGodowns([])); fetchOutlets().then((data) => setOutlets(data?.outlets || [])).catch(() => setOutlets([])); }, [godownMode]);
  useEffect(() => { load(); }, [sourceType, godownId, pendingOnly, showCompleted]);

  const sourceOptions = useMemo(() => [{ value: 'ALL', label: 'All sources' }, { value: 'FACTORY', label: 'Factory' }, { value: 'GODOWN', label: 'Godown' }], []);
  const godownOptions = useMemo(() => [{ value: 'ALL', label: 'All godowns' }, ...godowns.map((godown) => ({ value: godown.godownId, label: `${godown.godownName || godown.godownId} (${godown.godownId})` }))], [godowns]);
  const visibleLines = lines.filter((line) => !outletFilter || outletLabel(line.destinationOutletId, outlets).toLowerCase().includes(outletFilter.toLowerCase()));
  const groupedLines = dispatchGroups(newestFirst(visibleLines, ...(showCompleted ? ['dispatchedAt', 'createdAt'] : ['createdAt'])));
  const lineActions = line => (<div style={{ display: 'flex', gap: '0.5rem', justifyContent: 'flex-end' }}>
      {!godownMode && line.sourceType === 'FACTORY' && !line.vehicleLoadId && !Number(line.dispatchedQty || 0) && !pendingOnly && <span>{isDirectOutletPlan({ ...line, outletId: line.destinationOutletId }) ? 'Use NIM outlet dispatch above' : 'Add this plan in Create Load'}</span>}
      {!godownMode && line.sourceType === 'GODOWN' && <span>Assigned to godown</span>}
      {(godownMode || (!line.vehicleLoadId && line.sourceType==='FACTORY' && (pendingOnly || lines.some(other=>other.orderId===line.orderId && other.loadPlanId===line.loadPlanId && Number(other.dispatchedQty || 0)>0)))) && Number(line.dispatchedQty || 0) < Number(line.quantity || 0) && <Button writeAction variant="primary" onClick={() => { setDispatchError(''); setDispatchQuantity(String(Number(line.quantity || 0) - Number(line.dispatchedQty || 0))); setSelectedLine(line); }}><Truck size={17} /> Mark dispatched</Button>}
      {!godownMode && !line.vehicleLoadId && line.sourceType === 'FACTORY' && Number(line.dispatchedQty || 0) > 0 && <UndoPlanButton plan={line} action="dispatch" onUndone={load} />}
    </div>);

  const confirmDispatch = async () => {
    if (!selectedLine) return;
    const quantity = Number(dispatchQuantity);
    const remaining = Number(selectedLine.quantity) - Number(selectedLine.dispatchedQty || 0);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > remaining) {
      setDispatchError(`Enter a whole quantity between 1 and ${remaining}.`);
      return;
    }
    setDispatching(true); setDispatchError('');
    try {
      if (godownMode) await api.post(`/godown/assigned-dispatch/${selectedLine.orderId}/${selectedLine.loadPlanId}/${selectedLine.lineId}`, {quantity});
      else await manuallyDispatchFulfillment(selectedLine, quantity, pendingOnly);
      setSelectedLine(null);
      await load();
    } catch (requestError) {
      setDispatchError(requestError.response?.data?.error || 'Unable to mark this product as dispatched.');
    } finally { setDispatching(false); }
  };

  return <main className="dispatch-plans-page">
    {!godownMode && <VehicleLoads history={showCompleted} onChanged={load}/>}
    <section className="dispatch-plans-hero"><Truck size={29} /><div><p>FULFILLMENT CONTROL</p><h2>{godownMode ? 'Dispatch Assigned Orders' : pendingOnly ? 'Dispatch Pending' : 'Dispatch Plans'}</h2><span>Factory dispatch is confirmed by admin. Godown dispatch is confirmed by the assigned godown.</span></div></section>
    {!godownMode && !pendingOnly && !showCompleted && (
      <Card>
        <CardHeader title="NIM outlet dispatch" />
        <CardContent>
          {directListError && <p role="alert">{directListError}</p>}
          {!loading && !directListError && !directPlans.length && <p>No NIM outlet orders are awaiting direct dispatch.</p>}
          {newestFirst(directPlans, 'createdAt').map(plan => (
            <div key={plan.loadPlanId} className="allocation-product-group">
              <strong>{plan.orderDisplayId || plan.orderId} · {outletLabel(plan.outletId, outlets)}</strong>
              <Button writeAction onClick={() => { setDirectPlan(plan); setDirectData(null); void loadDirect(plan); }}>
                Dispatch
              </Button>
            </div>
          ))}
        </CardContent>
      </Card>
    )}
    <Card>
      <CardHeader title={showCompleted ? "Assigned products" : "Assigned products awaiting dispatch"} action={<Button variant="secondary" onClick={load} disabled={loading}><RefreshCw size={16} /> Refresh</Button>} />
      <CardContent>
        <div className="dispatch-plan-filters">
          {!pendingOnly && <Select label="Show" value={showCompleted ? 'ALL' : 'PENDING'} onChange={(event) => setShowCompleted(event.target.value === 'ALL')} options={[{ value: 'PENDING', label: 'Awaiting dispatch' }, { value: 'ALL', label: 'All assignments (including dispatched)' }]} />}
          {!godownMode && <Select label="Dispatch source" value={sourceType} onChange={(event) => { setSourceType(event.target.value); if (event.target.value !== 'GODOWN') setGodownId('ALL'); }} options={sourceOptions} />}
          {sourceType === 'GODOWN' && <Select label="Godown" value={godownId} onChange={(event) => setGodownId(event.target.value)} options={godownOptions} />}
          <div className="dispatch-plan-count"><MapPin size={18} /><strong>{visibleLines.length}</strong> pending product line{visibleLines.length === 1 ? '' : 's'}</div>
        </div>
        {loading ? <LoadingState message="Loading assigned dispatch plans..." /> : error ? <ErrorState error={error} onRetry={load} /> : <div className="dispatch-load-groups">
          {!groupedLines.length && <p>No assigned product lines are awaiting dispatch for this filter.</p>}
          {groupedLines.map(group=><section className="dispatch-load-group" key={group.key}>
            <header><div><h3>{dispatchGroupLabel(group.rows[0])}</h3><p>{group.rows[0].vehicleLoadId?'Assigned vehicle load':group.rows[0].sourceType==='FACTORY'?'Awaiting vehicle load assignment':'Godown dispatch assignment'} · Order {group.rows[0].orderDisplayId || group.rows[0].orderId}</p></div><strong>{group.rows.reduce((sum,line)=>sum+Math.max(0,Number(line.quantity || 0)-Number(line.dispatchedQty || 0)),0)} pending</strong></header>
            {godownMode && <OtherSourceAssignments items={group.rows[0].factoryAssignments} source="Factory"/>}
            {group.rows.map(line=><div className="dispatch-load-line" key={line.lineId || line.productId}>
              <div><strong>{customProductName(line.productName || line.productId,line.customSize)}<ProductCode item={line}/></strong><ProductMrp item={line}/>{line.isFree && <small>Complimentary product</small>}<small>Order {line.orderDisplayId || line.orderId} · {line.planDisplayId || line.loadPlanId?.slice(0,8)} · {sourceLabel(line,godowns)} → {line.destinationOutletName || outletLabel(line.destinationOutletId,outlets)}</small></div>
              <span>{line.dispatchedQty || 0} / {line.quantity || 0} dispatched</span>
              <div>{lineActions(line)}</div>
            </div>)}
          </section>)}
        </div>}
      </CardContent>
    </Card>
    <Modal isOpen={Boolean(selectedLine)} onClose={() => !dispatching && setSelectedLine(null)} title={`Mark dispatched — ${customProductName(selectedLine?.productName || 'Product',selectedLine?.customSize)}`}>
      {selectedLine && <div className="manual-dispatch-confirmation">
        <CheckCircle2 size={28} />
        <p>There are <strong>{Number(selectedLine.quantity || 0) - Number(selectedLine.dispatchedQty || 0)} unit(s)</strong> awaiting dispatch from <strong>{godownMode ? 'your godown' : sourceLabel(selectedLine, godowns)}</strong> to <strong>{selectedLine.destinationOutletName || outletLabel(selectedLine.destinationOutletId, outlets)}</strong>.</p>
        <Input label="Quantity to dispatch now" type="number" min="1" max={Number(selectedLine.quantity) - Number(selectedLine.dispatchedQty || 0)} step="1" value={dispatchQuantity} onChange={(event) => setDispatchQuantity(event.target.value)} disabled={dispatching} />
        <p>Any remaining quantity will stay in Orders → Dispatch Pending.</p>
        {selectedLine.sourceType === 'GODOWN' && <small>The same quantity will be deducted from this godown&apos;s reserved stock.</small>}
        {dispatchError && <div className="manual-dispatch-error">{dispatchError}</div>}
        <div className="manual-dispatch-actions"><Button variant="secondary" onClick={() => setSelectedLine(null)} disabled={dispatching}>Cancel</Button><Button writeAction variant="primary" onClick={confirmDispatch} disabled={dispatching}><Truck size={17} />{dispatching ? 'Marking…' : 'Confirm dispatch'}</Button></div>
      </div>}
    </Modal>
      <Modal isOpen={Boolean(directPlan)} onClose={() => !directBusy && setDirectPlan(null)}
        title={directPlan ? `Dispatch ${directPlan.displayId || directPlan.loadPlanId}` : ''}>
        {directError && <p role="alert">{directError}</p>}
        {directBusy && <p role="status">Updating dispatch…</p>}
        {directData && !directData.fulfillments?.length && (
          <Button writeAction disabled={directBusy} onClick={() => updateDirect()}>
            Use Factory for all products
          </Button>
        )}
        {directData?.fulfillments?.map(line => {
          const remaining = Number(line.quantity) - Number(line.dispatchedQty || 0);
          return <div key={line.lineId} className="allocation-product-group">
            <OrderProduct item={line} hideComplimentary />
            <span>{line.dispatchedQty || 0} / {line.quantity} dispatched</span>
            {remaining > 0 && (line.sourceType === 'FACTORY'
              ? <Button writeAction disabled={directBusy} onClick={() => updateDirect(line)}>Confirm dispatch of {remaining}</Button>
              : <span>Assigned to {outletLabel(line.sourceLocationId, outlets)} for dispatch</span>)}
          </div>;
        })}
      </Modal>

  </main>;
}
