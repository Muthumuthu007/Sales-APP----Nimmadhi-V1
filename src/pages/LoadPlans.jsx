import { newestFirst } from '../utils/newestFirst';
import './Orders.css';
import {orderContents} from '../utils/orderContents';
import OrderContentsColumn,{OrderContentsColumns} from '../components/OrderContentsColumn';
import ProductListBlocks from '../components/ProductListBlocks';
import {businessDate} from '../utils/businessDate';
import {splitAllocation, allocationPayload, combineAllocationSources} from '../utils/loadPlanAllocations';
import OrderProduct from '../components/OrderProduct';
import React, { useState, useEffect, useRef } from 'react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input, Select } from '../components/ui/Input';
import { LoadingState, ErrorState } from '../components/ui/StateContainers';
import {
  fetchLoadPlans, downloadLoadPlansExcel, fetchOutlets, fetchGodowns,
  fetchLoadPlanFulfillment, saveLoadPlanFulfillment,
} from '../api/manager';
import { outletLabel } from '../utils/outlets';
import './LoadPlans.css';
import UndoPlanButton from '../components/UndoPlanButton';

const compactId = (value) => {
  if (!value) return '—';
  const text = String(value);
  return text.length > 18 ? `${text.slice(0, 8)}…${text.slice(-6)}` : text;
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  }).format(date);
};

const planTabs = [
  {id: 'UNASSIGNED', label: 'Load Plans'},
  {id: 'ASSIGNED', label: 'Assigned Plans'},
  {id: 'FACTORY_SENT_GODOWN_PENDING', label: 'Factory dispatched, Godown pending'},
  {id: 'FACTORY_DISPATCHED', label: 'Dispatched from Factory'},
  {id: 'GODOWN_DISPATCHED', label: 'Dispatched from Godown'},
  {id: 'PENDING', label: 'Pending Approval'},
];

const LoadPlans = () => {
  const [reloadKey, setReloadKey] = useState(0);
  const [activeTab, setActiveTab] = useState('UNASSIGNED');
  const planType = activeTab === 'PENDING' ? 'PENDING' : 'APPROVED';
  const stage = planType === 'APPROVED' ? activeTab : undefined;
  const stageLabel = planTabs.find(tab => tab.id === activeTab)?.label;
  const waitingForGodown = activeTab === 'FACTORY_SENT_GODOWN_PENDING';
  const showSourceItems = activeTab === 'ASSIGNED' || waitingForGodown || activeTab.endsWith('_DISPATCHED');
  const [plans, setPlans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [successMsg, setSuccessMsg] = useState(null);

  const [detailsPlan, setDetailsPlan] = useState(null);
  const [allocationPlan, setAllocationPlan] = useState(null);
  const [allocationRows, setAllocationRows] = useState([]);
  const [allocationLoadFailed, setAllocationLoadFailed] = useState(false);
  const [allocationLoading, setAllocationLoading] = useState(false);
  const allocationRequest = useRef(0);
  const [allocationError, setAllocationError] = useState(null);
  const [savingAllocation, setSavingAllocation] = useState(false);

  const [isDownloading, setIsDownloading] = useState(false);
  const [outlets, setOutlets] = useState([]);
  const [godowns, setGodowns] = useState([]);
  const [selectedOutletId, setSelectedOutletId] = useState(() => sessionStorage.getItem('managerLogisticsOutletId') || 'ALL');

  useEffect(() => {
    let isMounted = true;
    fetchOutlets().then((response) => {
      if (isMounted) setOutlets(response?.outlets || []);
    }).catch(() => {
      if (isMounted) setOutlets([]);
    });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;
    fetchGodowns().then((response) => {
      if (isMounted) setGodowns(response?.godowns || []);
    }).catch(() => {
      if (isMounted) setGodowns([]);
    });
    return () => { isMounted = false; };
  }, []);

  useEffect(() => {
    let isMounted = true;

    async function loadData() {
      setLoading(true);
      setError(null);
      try {
        const response = await fetchLoadPlans(planType, stage);
        if (isMounted) {
          // Flatten items recursively or assume the endpoint returns an array of structured mappings
          setPlans(Array.isArray(response) ? response : (response.loadPlans || response.data || []));
        }
      } catch (err) {
        if (isMounted) {
          setError(err.response?.data?.message || err.message || 'Failed to fetch load plans.');
        }
      } finally {
        if (isMounted) {
          setLoading(false);
        }
      }
    }

    loadData();
    return () => { isMounted = false; };
  }, [planType, stage, reloadKey]);

  const planItems = (plan) => {
    if (!plan) return [];
    const items = plan?.items?.length ? plan.items : [plan];
    return items.map((item, index) => ({
      ...item,
      id: `${item.productId || item.product_id || index}-${index}`,
      productId: item.productId || item.product_id,
      productName: item.productName || item.product_name || item.productId || item.product_id,
      quantity: Number(item.quantity || 0),
    })).filter((item) => item.productId && item.quantity > 0);
  };

  const allocationProducts = new Map();
  for (const item of planItems(allocationPlan)) {
    const product = allocationProducts.get(item.productId);
    if (product) product.quantity += item.quantity;
    else allocationProducts.set(item.productId, { ...item, sources: [] });
  }
  allocationRows.forEach((row, index) => {
    allocationProducts.get(row.productId)?.sources.push({ row, index });
  });

  const openAllocation = async (plan) => {
    const requestId = ++allocationRequest.current;
    setAllocationLoading(true);
    setAllocationLoadFailed(false);
    setAllocationPlan(plan);
    setAllocationError(null);
    const items = planItems(plan);
    setAllocationRows(combineAllocationSources(items.map((item) => ({ ...item, sourceType: 'FACTORY', sourceLocationId: 'FACTORY' }))));
    try {
      const existing = await fetchLoadPlanFulfillment(plan.loadPlanId || plan.id, plan.orderId);
      if (requestId !== allocationRequest.current) return;
      const resolvedPlan={...plan,items:existing?.items?.length?existing.items:plan.items,independentComplimentarySources:existing?.independentComplimentarySources};
      const resolvedItems=planItems(resolvedPlan);
      setAllocationPlan(resolvedPlan);
      setAllocationRows(combineAllocationSources(resolvedItems.map(item=>({...item,sourceType:'FACTORY',sourceLocationId:'FACTORY'}))));
      const lines = existing?.fulfillments || [];
      if (lines.length) {
        setAllocationRows(combineAllocationSources([...lines.map((line, index) => ({
          ...resolvedItems.find(item => item.productId === line.productId),
          ...line,
          id: `${line.productId}-${index}`,
          productId: line.productId,
          productName: line.productName || line.productId,
          quantity: Number(line.quantity || 0),
          locked: Number(line.dispatchedQty || 0) > 0 || Number(line.receivedQty || 0) > 0,
          sourceType: line.sourceType,
          sourceLocationId: line.sourceLocationId || 'FACTORY',
        })),...resolvedItems.filter(item=>!lines.some(line=>line.productId===item.productId)).map(item=>({...item,sourceType:'FACTORY',sourceLocationId:'FACTORY'}))]));
      }
    } catch {
      if (requestId === allocationRequest.current) { setAllocationLoadFailed(true); setAllocationError('Unable to load saved assignments. Close and retry before changing sources.'); }
    } finally {
      if (requestId === allocationRequest.current) setAllocationLoading(false);
    }
  };

  const updateAllocationRow = (index, patch) => {
    if (!allocationLoadFailed) setAllocationError(null);
    setAllocationRows((rows) => rows.map((row, rowIndex) => (
      rowIndex === index ? { ...row, ...patch } : row
    )));
  };

  const saveAllocation = async () => {
    if (!allocationPlan || allocationLoading || allocationLoadFailed) return;
    const result = allocationPayload(planItems(allocationPlan), allocationRows);
    if (result.error) { setAllocationError(result.error); return; }
    setSavingAllocation(true);
    setAllocationError(null);
    try {
      await saveLoadPlanFulfillment(allocationPlan.loadPlanId || allocationPlan.id, {
        orderId: allocationPlan.orderId,
        allocations: result.allocations,
      });
      setSuccessMsg(`Sources assigned for ${allocationPlan.displayId || compactId(allocationPlan.loadPlanId || allocationPlan.id)}.`);
      setAllocationPlan(null);
      setReloadKey(key => key + 1);
    } catch (err) {
      setAllocationError(err.response?.data?.error || err.response?.data?.message || 'Unable to save source assignments.');
    } finally {
      setSavingAllocation(false);
    }
  };

  const handleDownloadExcel = async () => {
    setIsDownloading(true);
    setError(null);
    try {
      const blob = await downloadLoadPlansExcel(planType, stage);
      // Create secure object URL from the raw blob
      const url = window.URL.createObjectURL(new Blob([blob]));
      const link = document.createElement('a');
      link.href = url;


      const localISOTime = businessDate();
      link.setAttribute('download', `${activeTab.toLowerCase()}_load_plans_${localISOTime}.xlsx`);

      document.body.appendChild(link);
      link.click();

      // Cleanup DOM
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch {
      setError('Failed to download the Excel representation. Please try again.');
    } finally {
      setIsDownloading(false);
    }
  };

  const planActions = row => (
      <div className="load-plan-actions">
        <Button
          variant="secondary"
          className="view-plan-button"
          onClick={() => setDetailsPlan(row)}
        >
          View
        </Button>
        {(['UNASSIGNED', 'ASSIGNED'].includes(activeTab) || waitingForGodown) ? (
          <>
            <Button writeAction variant="secondary" className="assign-source-button" onClick={() => openAllocation(row)}>
              Assign source
            </Button>
            {activeTab === 'ASSIGNED' && <UndoPlanButton plan={row} action="assignment" onUndone={() => setReloadKey(key => key + 1)} />}
            {activeTab === 'UNASSIGNED' && <UndoPlanButton plan={row} action="approval" onUndone={() => setReloadKey(key => key + 1)} />}
          </>
        ) : (
          <span style={{ color: 'var(--color-text-muted)', fontSize: '0.75rem' }}>-</span>
        )}
      </div>
  );

  const outletOptions = [
    { value: 'ALL', label: 'All outlets' },
    ...outlets.map((outlet) => ({ value: outlet.outletId, label: `${outlet.outletId}${outlet.outletName || outlet.username ? ` — ${outlet.outletName || outlet.username}` : ''}` })),
  ];
  const visiblePlans = selectedOutletId === 'ALL'
    ? plans
    : plans.filter((plan) => plan.outletId === selectedOutletId);

  const handleOutletChange = (event) => {
    const outletId = event.target.value;
    setSelectedOutletId(outletId);
    sessionStorage.setItem('managerLogisticsOutletId', outletId);
  };

  return (
    <div className="load-plans-page">
      <div className="load-plans-toolbar">
        <div>
          <h2>Production Load Plans</h2>
          <p>Assign each item to Factory or a Godown. Use Dispatch Plans to confirm each source&apos;s product dispatch.</p>
        </div>
        <div className="load-plan-toolbar-actions">
          <Select
            label="Outlet"
            value={selectedOutletId}
            onChange={handleOutletChange}
            options={outletOptions}
          />
          <Button
            variant="secondary"
            onClick={handleDownloadExcel}
            disabled={isDownloading || loading || plans.length === 0}
          >
            {isDownloading ? 'Downloading...' : 'Export to Excel'}
          </Button>
        </div>
      </div>

      {successMsg && (
        <div style={{ padding: '0.75rem', backgroundColor: 'var(--color-green)', color: 'white', borderRadius: '4px' }}>
          {successMsg}
        </div>
      )}

      <Card>
        <CardHeader title="Load plans"
          action={
            <div className="load-plan-tabs">
              {planTabs.map(tab => (
                <Button key={tab.id} variant={activeTab === tab.id ? 'primary' : 'secondary'}
                  aria-pressed={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
                  {tab.label}
                </Button>
              ))}
            </div>
          }
        />

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState error={error} onRetry={() => setReloadKey(key => key + 1)} />
        ) : (
          <CardContent style={{ padding: 0 }}>
            <div className="order-summary-list load-plan-summary-list">
              {!visiblePlans.length && <p className="order-list-empty">No load plans found for this selection.</p>}
              {newestFirst(visiblePlans, 'createdAt').map(row => {
                const items=row.items?.length?row.items:[row],contents=orderContents(items, {assignedOnly: showSourceItems});
                return <article className="order-summary-card" key={row.loadPlanId}>
                  <div className="order-summary-heading"><div><strong className="order-summary-reference">{row.displayId || compactId(row.loadPlanId)}</strong><span className="order-summary-outlet">{outletLabel(row.outletId,outlets)}</span></div><span className="load-plan-order-reference">Order {row.orderDisplayId || '—'}</span></div>
                  <div className="order-summary-meta"><span>Created by <strong>{row.createdByName || 'Not recorded'}</strong></span><span>{formatDateTime(row.createdAt)}</span><span>{row.isCustomized?'Customized':'Standard'} order</span></div>
                  <div className="order-summary-bottom"><div className="order-summary-counts"><span><strong>{contents.productTotal}</strong> {waitingForGodown ? 'awaiting Godown dispatch' : activeTab === 'ASSIGNED' ? 'awaiting dispatch' : activeTab.endsWith('_DISPATCHED') ? 'dispatched' : 'ordered'}</span><span><strong>{contents.complimentaryTotal || contents.offerTotal}</strong> complimentary {contents.complimentaryTotal?'allocated':contents.offerTotal?'offered':'items'}{contents.complimentaryTotal>0 && contents.offerTotal>0?` · ${contents.offerTotal} additionally offered`:''}</span></div>{planActions(row)}</div>
                  <details className="order-summary-details"><summary>View products and complimentary items</summary><div className="order-summary-contents"><section><h3>Products ordered</h3><OrderContentsColumn items={items} assignedOnly={showSourceItems}/></section><section><h3>Complimentary products</h3><OrderContentsColumn items={items} complimentary assignedOnly={showSourceItems}/></section></div></details>
                </article>;
              })}
            </div>
          </CardContent>
        )}
      </Card>

      <Modal
        className="allocation-dialog"
        isOpen={Boolean(allocationPlan)}
        onClose={() => { if (!savingAllocation) { allocationRequest.current++; setAllocationPlan(null); } }}
        title={`Assign fulfillment source — ${allocationPlan?.displayId || compactId(allocationPlan?.loadPlanId)}`}
      >
        <p>Outlet: <strong>{outletLabel(allocationPlan?.outletId, outlets)}</strong></p>
        <p className="allocation-help">{allocationPlan?.independentComplimentarySources?'Assign the main product and each complimentary product independently. For example, send the bed from Factory and pillows from Godown, or choose the same source for both. Godown quantities are reserved when saved.':'Split an approved product between Factory and Godown. Source quantities must match the approved quantity. Godown quantities are reserved when saved.'}</p>
        {allocationError && <div role="alert" className="allocation-error">{allocationError}</div>}
        {allocationLoading && <p role="status">Loading source assignments…</p>}
        <fieldset className="allocation-fields" disabled={savingAllocation || allocationLoading}>
        <div className="allocation-list">
          <ProductListBlocks items={[...allocationProducts.values()]} renderItem={product => {
            const assigned = product.sources.reduce((sum, { row }) => sum + Number(row.quantity || 0), 0);
            return <section key={product.productId} className="allocation-product-group">
              <div className="allocation-product">
                <OrderProduct item={product} hideComplimentary />
                <span style={{ color: assigned === product.quantity ? 'var(--color-green)' : 'var(--color-red)' }}>
                  {assigned} / {product.quantity} units assigned
                </span>
              </div>
              {product.sources.map(({ row, index }, sourceIndex) => (
                <div className="allocation-row" key={row.id}>
                  <div className="allocation-product">
                    <strong>Source {sourceIndex + 1}{row.locked ? ' · Dispatch or receipt recorded' : ''}</strong>
                    <div className="allocation-row-actions">
                      <Button size="sm" variant="secondary" disabled={row.locked || Number(row.quantity) < 2} onClick={() => setAllocationRows(rows => splitAllocation(rows, index, crypto.randomUUID()))}>Split quantity</Button>
                      {!row.locked && product.sources.length > 1 && <Button size="sm" variant="secondary" onClick={() => setAllocationRows(rows => rows.filter((_, rowIndex) => rowIndex !== index))}>Remove source</Button>}
                    </div>
                  </div>
                  <Input disabled={row.locked} label={`Quantity — source ${sourceIndex + 1}`} type="number" min="1" step="1" value={row.quantity} onChange={event=>updateAllocationRow(index,{quantity:event.target.value})} />
                  <Select
                    disabled={row.locked}
                    label={`Dispatch from — source ${sourceIndex + 1}`}
                    value={row.sourceType}
                    onChange={(event) => updateAllocationRow(index, {
                      sourceType: event.target.value,
                      sourceLocationId: event.target.value === 'FACTORY' ? 'FACTORY' : '',
                    })}
                    options={[{ value: 'FACTORY', label: 'Factory' }, { value: 'GODOWN', label: 'Godown' }]}
                  />
                  {row.sourceType === 'GODOWN' && (
                    <Select
                      disabled={row.locked}
                      label={`Godown — source ${sourceIndex + 1}`}
                      value={row.sourceLocationId === 'FACTORY' ? '' : row.sourceLocationId}
                      onChange={(event) => updateAllocationRow(index, { sourceLocationId: event.target.value })}
                      options={[{ value: '', label: 'Select Godown' }, ...godowns.map((godown) => ({ value: godown.godownId, label: `${godown.godownName || godown.godownId} (${godown.godownId})` }))]}
                    />
                  )}
                </div>
              ))}
            </section>;
          }}/>
        </div>
        </fieldset>
        <div className="allocation-actions">
          <Button variant="secondary" onClick={() => setAllocationPlan(null)} disabled={savingAllocation}>Cancel</Button>
          <Button writeAction variant="primary" onClick={saveAllocation} disabled={savingAllocation || allocationLoading || allocationLoadFailed || !allocationRows.some(row => !row.locked)}>{savingAllocation ? 'Saving...' : 'Save source assignments'}</Button>
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(detailsPlan)}
        onClose={() => setDetailsPlan(null)}
        title={`Load Plan ${detailsPlan?.displayId || compactId(detailsPlan?.loadPlanId)}`}
        className="load-plan-details-modal"
      >
        <div className="load-plan-detail-summary">
          <div><span>Outlet</span><strong>{outletLabel(detailsPlan?.outletId, outlets)}</strong></div>
          <div><span>Order reference</span><strong>{detailsPlan?.orderDisplayId || compactId(detailsPlan?.orderId)}</strong></div>
          <div><span>Created</span><strong>{formatDateTime(detailsPlan?.createdAt)}</strong></div>
          <div><span>Status</span><strong>{stageLabel}</strong></div>
        </div>
        <div className="load-plan-detail-items">
          <h4>Items in this load plan</h4>
<OrderContentsColumns items={detailsPlan?.items || []} assignedOnly={showSourceItems}/>
        </div>
      </Modal>
    </div>
  );
};

export default LoadPlans;
