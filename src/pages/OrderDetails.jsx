import ProductCode from '../components/ProductCode';
import {orderContents} from '../utils/orderContents';
import {AuthContext} from '../context/AuthContext';
import {canAccessAdminPath,isReadOnlyAdmin} from '../auth/adminAccess';
import ProductMrp from '../components/ProductMrp';
import './OrderDetails.css';
import GroupedProductPicker from '../components/GroupedProductPicker';
import {productionOption} from '../utils/productHierarchy';
import OrderProduct from '../components/OrderProduct';
import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { LoadingState, ErrorState } from '../components/ui/StateContainers';
import { fetchAllOrders, approveOrder, rejectOrder, fetchOutlets, fetchLoadPlans, fetchOutletStockForApproval, fetchGodowns, fetchGodownStock } from '../api/manager';
import api from '../api/axios';
import UndoPlanButton from '../components/UndoPlanButton';
import { isDirectOutletPlan, outletLabel } from '../utils/outlets';

const OrderDetails = () => {
  const {adminAccess}=React.useContext(AuthContext);
  const viewOnly=isReadOnlyAdmin(adminAccess);
  const { id } = useParams(); // refers to orderId
  const navigate = useNavigate();
  const location = useLocation();
  
  const [order, setOrder] = useState(location.state?.order || null);
  const [loading, setLoading] = useState(!location.state?.order);
  const [error, setError] = useState(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState(null);
  const [outlets, setOutlets] = useState([]);
  const [approvedPlans, setApprovedPlans] = useState([]);
  const [plansError, setPlansError] = useState('');
  const [outletStock, setOutletStock] = useState({});
  const [stockLoading, setStockLoading] = useState(true);
  const [stockError, setStockError] = useState('');
  const [stockRefresh, setStockRefresh] = useState(0);
  const [godownBalances, setGodownBalances] = useState([]);
  const [godownStockLoading, setGodownStockLoading] = useState(true);
  const [godownStockError, setGodownStockError] = useState('');
  useEffect(() => {
    if (!order?.outletId) return;
    let active = true;
    setGodownStockLoading(true);
    setGodownStockError('');
    setGodownBalances([]);
    async function loadGodownStock() {
      try {
        const { godowns = [] } = await fetchGodowns();
        const balances = await Promise.allSettled(godowns.map(async (godown) => {
          const { stock = [] } = await fetchGodownStock(godown.godownId);
          return {
            ...godown,
            quantities: new Map(stock.map(row => [row.productId, Math.max(0, Number(row.availableQty))])),
          };
        }));
        if (!active) return;
        setGodownBalances(balances.map((result, index) => result.status === 'fulfilled' ? result.value : godowns[index]));
      } catch {
        if (active) setGodownStockError('Godown stock is unavailable.');
      } finally {
        if (active) setGodownStockLoading(false);
      }
    }
    void loadGodownStock();
    return () => { active = false; };
  }, [order?.outletId, stockRefresh]);
  useEffect(() => {
    if (!order?.outletId) return;
    let active = true;
    setStockLoading(true); setStockError(''); setOutletStock({});
    fetchOutletStockForApproval(order.outletId).then((data) => {
      if (active) setOutletStock(Object.fromEntries((data.products || []).map((product) => [product.product_id, product])));
    }).catch(() => { if (active) setStockError('Outlet stock is unavailable.'); })
      .finally(() => { if (active) setStockLoading(false); });
    return () => { active = false; };
  }, [order?.outletId, stockRefresh]);
  useEffect(() => {
    let active = true;
    fetchLoadPlans('APPROVED').then((data) => {
      if (active) setApprovedPlans((data.loadPlans || []).filter((plan) => plan.orderId === id));
    }).catch(() => { if (active) setPlansError('Unable to load approvals for undo. Open Load Plans to retry.'); });
    return () => { active = false; };
  }, [id]);

  const [isRejectModalOpen, setIsRejectModalOpen] = useState(false);
  const [rejectRemarks, setRejectRemarks] = useState('');

  // We maintain an explicit array of items with their approval data decoupled from the baseline 'order.items'
  const [approvalItems, setApprovalItems] = useState([]);

  // Fetch optional product options so free items dropdown works gracefully
  const [productOptions, setProductOptions] = useState([{ label: 'Loading products...', value: '' }]);

  useEffect(() => {
    let isMounted = true;
    
    // 1. Resolve Order Fallback if lost state
    async function loadOrder() {
      if (!location.state?.order) {
        try {
          const response = await fetchAllOrders();
          const returnedOrders = Array.isArray(response) ? response : (response.orders || []);
          const list = Array.isArray(returnedOrders) ? returnedOrders : Object.values(returnedOrders).flat();
          const found = list.find(o => o.orderId === id || o.id === id);
          if (found) {
             if (isMounted) setOrder(found);
          } else {
             if (isMounted) setError('Order not found.');
          }
        } catch (err) {
          if (isMounted) setError(err.message || 'Failed to fetch order details.');
        } finally {
          if (isMounted) setLoading(false);
        }
      }
    }

    // 2. Resolve global products for free items dropdown
    async function loadProducts() {
      try {
        // Safe relative internal call to api
        const res = await api.get('/products');
        const list = res?.products || [];
        const options = [{ label: 'Select product...', value: '' }, ...list.filter(p=>p.isAccessory).map(p => {
          if (typeof p === 'object' && p) {
            const pid = p.id || p.product_id || p.uuid;
            const pname = p.name || p.product_name || p.title;
            return { ...productionOption(p), label: pname || pid, value: pid || pname };
          }
          return { label: String(p), value: String(p) };
        })];
        if (isMounted) setProductOptions(options);
      } catch {
        if (isMounted) setProductOptions([{ label: 'Product List Unavailable', value: '' }]);
      }
    }

    loadOrder();
    loadProducts();
    
    return () => { isMounted = false; };
  }, [id, location.state]);

  useEffect(() => {
    fetchOutlets().then((response) => setOutlets(response?.outlets || [])).catch(() => setOutlets([]));
  }, []);

  // Synchronize dynamic table inputs on order load securely verifying state
  useEffect(() => {
    if (order && order.items && approvalItems.length === 0) {
      const initialized = order.items.map(item => {
        const ordered = Number(item.orderedQty || item.quantity || 0);
        const approved = Number(item.approvedQty || 0);
        const pending = item.pendingQty !== undefined ? Number(item.pendingQty) : (ordered - approved);

        return {
          product_id: item.product_id || item.id,
          productName: item.productName || item.name || item.product_id,
          orderedQty: ordered,
          pendingQty: pending,
          approvedQty: approved,
          maxProduce: Number(item.maxProduce || 0),
          complimentaryOffers: item.complimentaryOffers,
          baseProductId: item.baseProductId,
          groupPath: item.groupPath,
          customSize: item.customSize,
          isCustomized: item.isCustomized,
          approveDelta: '', // Let user type explicitly
          freeItems: Array.isArray(item.freeItems) ? item.freeItems.map(f => ({
            productName: f.productName,
            product_id: f.product_id || '',
            quantity: Number(f.quantity || 1)
          })) : []
        };
      }).filter(item => {
        const isEditableState = order.status === 'PENDING' || order.status === 'PARTIALLY_APPROVED' || order.status === 'PARTIAL';
        return isEditableState ? item.pendingQty > 0 : true;
      });
      setApprovalItems(initialized);
    }
  }, [order]);

  const handleDeltaChange = (idx, value) => {
    const val = value === '' ? '' : Number(value);
    const newItems = [...approvalItems];
    
    // Hard constraint limits
    if (val !== '' && val < 0) return;
    if (val !== '' && val > newItems[idx].pendingQty) return;
    
    newItems[idx].approveDelta = val;
    setApprovalItems(newItems);
  };

  const addFreeItem = (idx) => {
    const newItems = [...approvalItems];
    newItems[idx].freeItems.push({ product_id: '', quantity: 1 });
    setApprovalItems(newItems);
  };

  const updateFreeItem = (itemIdx, freeIdx, field, val) => {
    const newItems = [...approvalItems];
    newItems[itemIdx].freeItems[freeIdx][field] = val;
    setApprovalItems(newItems);
  };

  const removeFreeItem = (itemIdx, freeIdx) => {
    const newItems = [...approvalItems];
    newItems[itemIdx].freeItems.splice(freeIdx, 1);
    setApprovalItems(newItems);
  };

  const handleSubmit = async () => {
    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);

    try {
      const approvedItemsPayload = approvalItems
        .filter(item => item.approveDelta !== '' && Number(item.approveDelta) > 0)
        .map(item => ({
          product_id: item.product_id,
          approveDelta: Number(item.approveDelta),
          // Clean up free items array recursively removing empties
          freeItems: item.freeItems.filter(f => f.product_id && Number(f.quantity) > 0).map(f => ({
            product_id: f.product_id,
            quantity: Number(f.quantity)
          }))
        }));

      if (approvedItemsPayload.length === 0) {
        throw new Error('You must assign an approveDelta > 0 for at least one item.');
      }

      const payload = {
        outletId: order.outletId || 'Unknown',
        approvedItems: approvedItemsPayload
      };

      await approveOrder(id, payload);
      
      setSuccessMsg('Order approval processed successfully!');
      
      // Delay brief then fall back uniformly
      setTimeout(() => navigate(isDirectOutletPlan(order) && canAccessAdminPath(adminAccess, '/dispatch-plans')
        ? '/dispatch-plans' : '/orders'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Approval processing failed.');
      setIsSubmitting(false); // only re-enable on failure
    }
  };

  const handleReject = async () => {
    if (!rejectRemarks.trim()) {
      setError('Please provide remarks explaining the rejection.');
      setIsRejectModalOpen(false);
      return;
    }

    setError(null);
    setSuccessMsg(null);
    setIsSubmitting(true);
    setIsRejectModalOpen(false);

    try {
      const payload = {
        outletId: order.outletId || 'Unknown',
        remarks: rejectRemarks
      };

      await rejectOrder(id, payload);
      
      setSuccessMsg('Order has been completely rejected successfully.');
      setTimeout(() => navigate('/orders'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || err.message || 'Failed to reject order.');
      setIsSubmitting(false);
    }
  };

  if (loading) return <LoadingState />;
  if (error && !order) return <ErrorState error={error} />;
  if (!order) return <ErrorState error="Critical data missing." />;

  const isEditable = !viewOnly && (order.status === 'PENDING' || order.status === 'PARTIALLY_APPROVED' || order.status === 'PARTIAL');

  return (
    <div className="page-stack order-approval-page">
      <div className="page-header" style={{ justifyContent: 'flex-start' }}>
        <button aria-label="Back to orders" onClick={() => navigate('/orders')} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-text-muted)' }}>
          <ArrowLeft size={24} />
        </button>
        <h2 style={{ margin: 0 }}>Order approval — {order.displayId || order.orderId || order.id}</h2>
        <Badge status={order.status} />
        {order.isCustomized && <strong style={{ color: 'var(--color-primary)' }}>Customized order</strong>}
      </div>

      {error && (
        <div style={{ padding: '1rem', backgroundColor: 'var(--color-red)', color: 'white', borderRadius: '4px' }}>
          {error}
        </div>
      )}
      
      {successMsg && (
        <div style={{ padding: '1rem', backgroundColor: 'var(--color-green)', color: 'white', borderRadius: '4px' }}>
          {successMsg}
        </div>
      )}

      <div className="order-details-layout">
        <Card style={{ alignSelf: 'start' }}>
          <CardHeader title="Order details" />
          <CardContent style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div>
              <span className="text-muted">Outlet:</span>
              <div className="font-semibold">{outletLabel(order.outletId, outlets)}</div>
            </div>
            <div>
              <span className="text-muted">Created by:</span>
              <div className="font-semibold">{order.createdByName || (order.createdBy ? 'Name unavailable' : 'Not recorded')}</div>
            </div>
            <div>
              <span className="text-muted">Date Logged:</span>
              <div className="font-semibold">{order.createdAt && !Number.isNaN(new Date(order.createdAt).getTime()) ? new Date(order.createdAt).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short'}) : 'Not recorded'}</div>
            </div>
            {order.status !== 'PENDING' && (
              <div style={{ padding: '0.75rem', backgroundColor: 'var(--color-secondary)', borderRadius: '4px', fontSize: '0.875rem' }}>
                Note: Orders no longer pending may already possess fulfilled partial elements constraint checking.
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader title="Order approval" />
          <CardContent style={{ padding: 0 }}>
            <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '0.5rem' }}>
              <Button variant="secondary" onClick={() => setStockRefresh((value) => value + 1)} disabled={stockLoading || godownStockLoading}>Refresh stock</Button>
            </div>
            {/* Custom Table Interface */}
            <div className="approval-table-wrapper">
              <table className="approval-table">
                <thead>
                  <tr>
                    <th>Products ordered</th><th>MRP</th>
                    <th style={{ textAlign: 'center' }}>Ordered / Pending</th>
                    {isEditable && <th style={{ textAlign: 'center' }}>Approve Qty</th>}
                    <th>Complimentary products</th>
                  </tr>
                </thead>
                <tbody>
                  {approvalItems.map((item, idx) => (
                    <tr key={idx}>
                      <td data-label="Product">
                        <OrderProduct hideMrp item={{...item,freeItems:[],complimentaryOffers:[]}} />
                        {item.isCustomized && <small style={{ color: 'var(--color-primary)' }}>Customized size</small>}
                        <details className="approval-product-id"><summary>Product reference</summary>{item.product_id}</details>
                        <div role="status" style={{ display: 'inline-block', marginTop: '0.35rem', padding: '0.25rem 0.5rem', borderRadius: '4px', background: 'var(--color-secondary)', fontSize: '0.8rem' }}>
                          {stockLoading ? 'Loading outlet stock…' : stockError ? <span>{stockError}</span> : outletStock[item.product_id] ? <>
                            Outlet stock: <strong>{outletStock[item.product_id].quantity} unit(s)</strong>
                            {outletStock[item.product_id].quantity === 0 && <span> · Out of stock</span>}
                            <small style={{ display: 'block', color: 'var(--color-text-muted)' }}>Latest stock date: {outletStock[item.product_id].stockDate}</small>
                          </> : <span>No outlet stock recorded</span>}
                        </div>
                        <div style={{ marginTop: '0.35rem', fontSize: '0.8rem' }}>
                          <strong>Godown stock available</strong>
                          {godownStockLoading ? <div>Loading godown stock…</div>
                            : godownStockError ? <div>{godownStockError}</div>
                            : !godownBalances.length ? <div>No godowns configured</div>
                            : godownBalances.map(godown => (
                              <div key={godown.godownId}>
                                {godown.godownName || godown.godownId}: {godown.quantities
                                  ? `${godown.quantities.get(item.product_id) ?? 0} unit(s)`
                                  : 'Unavailable'}
                              </div>
                            ))}
                        </div>
                        {item.maxProduce !== undefined && (
                          <div style={{ fontSize: '0.75rem', color: 'var(--color-primary)' }}>{item.isCustomized ? 'Base model capacity' : 'Max Production'}: {item.maxProduce}</div>
                        )}
                      </td>
                      
                      <td data-label="MRP"><ProductMrp item={item} label={false}/></td>
                      <td data-label="Ordered / Pending" style={{ textAlign: 'center' }}>
                        <div className="approval-count"><span>Ordered</span><strong>{item.orderedQty}</strong></div>
                        <div className="approval-count approval-pending"><span>Pending</span><strong>{item.pendingQty}</strong></div>
                        {item.approvedQty > 0 && <div style={{ fontSize: '0.75rem', color: 'var(--color-green)' }}>({item.approvedQty} previously approved)</div>}
                      </td>

                      {isEditable && (
                        <td data-label="Approve quantity" style={{ textAlign: 'center' }}>
                          <input
                            aria-label={`Approve quantity for ${item.productName || item.product_id}`}
                            type="number" 
                            min="0" 
                            max={item.pendingQty}
                            value={item.approveDelta}
                            onChange={(e) => handleDeltaChange(idx, e.target.value)}
                            disabled={isSubmitting || item.pendingQty === 0 || !isEditable}
                            style={{
                              width: '80px',
                              padding: '0.5rem',
                              border: '1px solid var(--color-border)',
                              borderRadius: '4px',
                              textAlign: 'center',
                              fontFamily: 'inherit',
                              borderColor: item.approveDelta > 0 ? 'var(--color-primary)' : ''
                            }}
                            placeholder="0"
                          />
                        </td>
                      )}

                      <td data-label="Complimentary products">
                        {(!isEditable || !item.freeItems.length || item.complimentaryOffers?.length) && <div className="approval-gifts">
                          {orderContents([{...item,freeItems:isEditable?[]:item.freeItems}]).complimentary.length ? orderContents([{...item,freeItems:isEditable?[]:item.freeItems}]).complimentary.map((gift, giftIndex) => <div className="approval-gift" key={`${gift.productId || gift.product_id}-${giftIndex}`}>
                            <div><strong>{gift.productName || gift.freeProductName || gift.productId || gift.product_id}<ProductCode item={gift} productId={gift.freeProductId}/></strong><small>{gift.isOfferEstimate ? 'Saved offer · included when approved' : 'Allocated complimentary item'}</small></div>
                            <span className="approval-gift-quantity">× {gift.quantity ?? gift.orderedQty ?? '—'}</span>
                          </div>) : <span className="text-muted">No complimentary items</span>}
                        </div>}
                        {isEditable && item.freeItems.length > 0 && (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.5rem' }}>
                            {item.freeItems.map((fItem, fIdx) => (
                              <div key={fIdx} className="complimentary-item-editor">
                                <GroupedProductPicker label="Complimentary accessory"
                                  options={productOptions}
                                  value={fItem.product_id}
                                  onChange={(value) => updateFreeItem(idx, fIdx, 'product_id', value)}
                                  disabled={isSubmitting || !isEditable}
                                />
                                <Input label="Complimentary quantity"
                                  type="number" 
                                  min="1" 
                                  value={fItem.quantity}
                                  onChange={(e) => updateFreeItem(idx, fIdx, 'quantity', e.target.value)}
                                  disabled={isSubmitting || !isEditable}
                                />
                                <button 
                                  aria-label="Remove complimentary item"
                                  onClick={() => removeFreeItem(idx, fIdx)}
                                  // Minimalize visual clutter
                                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--color-red)' }}
                                  disabled={isSubmitting || !isEditable}
                                >
                                  <X size={16} />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                        {isEditable && (
                          <Button 
                            variant="secondary" 
                            onClick={() => addFreeItem(idx)}
                            disabled={isSubmitting || item.pendingQty === 0}
                            style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', padding: '0.25rem 0.5rem', fontSize: '0.75rem' }}
                          >
                            <Plus size={14} /> Add Free Item
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                  {approvalItems.length === 0 && (
                    <tr>
                      <td colSpan={isEditable ? "5" : "4"} style={{ padding: '2rem', textAlign: 'center', color: 'var(--color-text-muted)' }}>
                        No items tracked.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="approval-quantity-summary" aria-label="Order quantity totals">
              <span>Total ordered: <strong>{orderContents(approvalItems).productTotal}</strong></span>
              <span>Approval pending: <strong>{approvalItems.reduce((total,item)=>total+Number(item.pendingQty || 0),0)}</strong></span>
              {isEditable&&<span>Approving now: <strong>{approvalItems.reduce((total,item)=>total+Number(item.approveDelta || 0),0)}</strong></span>}
            </div>
          </CardContent>
          {isEditable && (
            <div className="order-approval-actions" style={{ padding: '1rem', borderTop: '1px solid var(--color-border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', backgroundColor: 'var(--color-secondary)' }}>
              <Button 
                variant="danger" 
                onClick={() => setIsRejectModalOpen(true)}
                disabled={isSubmitting}
              >
                Reject Entire Order
              </Button>
              <Button 
                variant="primary" 
                onClick={handleSubmit}
                disabled={isSubmitting || approvalItems.length === 0 || approvalItems.every(i => i.approveDelta === '' || i.approveDelta <= 0)}
                style={{ paddingLeft: '2rem', paddingRight: '2rem' }}
              >
                {isSubmitting ? 'Transmitting...' : 'Submit Approval Modifications'}
              </Button>
            </div>
          )}
        </Card>
      </div>

      {(approvedPlans.length > 0 || plansError) && <Card>
        <CardHeader title="Undo approval" />
        <CardContent>
          {plansError && <p role="alert">{plansError}</p>}
          <p>Undo dispatch and source assignment in Load Plans first, then undo the approval you want to return to Pending.</p>
          {approvedPlans.map((plan) => <div key={plan.loadPlanId} style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
            <span>{plan.displayId || plan.loadPlanId}</span>
            <UndoPlanButton plan={plan} action="approval" onUndone={() => navigate('/orders')} />
          </div>)}
        </CardContent>
      </Card>}

      <Modal
        isOpen={isRejectModalOpen} 
        onClose={() => setIsRejectModalOpen(false)}
        title="Confirm Order Rejection"
      >
        <p style={{ marginTop: '0.5rem', marginBottom: '1rem' }}>
          Are you truly sure you want to officially reject order <strong>{order.orderId || order.id}</strong>? If an order is partially processed, rejecting it will halt further production mapping.
        </p>
        <Input 
          label="Rejection Remarks (Required)"
          placeholder="e.g. Out of stock, invalid request..."
          value={rejectRemarks}
          onChange={(e) => setRejectRemarks(e.target.value)}
        />
        <div style={{ display: 'flex', gap: '1rem', marginTop: '1.5rem', justifyContent: 'flex-end' }}>
          <Button variant="secondary" onClick={() => setIsRejectModalOpen(false)}>Cancel</Button>
          <Button variant="danger" onClick={handleReject} disabled={!rejectRemarks.trim()}>Confirm Rejection</Button>
        </div>
      </Modal>
    </div>
  );
};

export default OrderDetails;
