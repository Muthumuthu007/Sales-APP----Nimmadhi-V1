import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Card, CardHeader, CardContent } from '../components/ui/Card';
import { LoadingState } from '../components/ui/StateContainers';
import { fetchDashboardSummary, fetchOrders, fetchOutlets } from '../api/manager';
import { outletLabel } from '../utils/outlets';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { Package, Truck, CheckCircle, AlertTriangle, DollarSign } from 'lucide-react';
import './Dashboard.css';

const unitFormat = new Intl.NumberFormat('en-IN');
const dayFormat = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const dayLabel = date => dayFormat.format(new Date(date + 'T00:00:00Z'));

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState(null);
  const [pendingOrders, setPendingOrders] = useState([]);
  const [outlets, setOutlets] = useState([]);

  useEffect(() => {
    let isMounted = true;
    
    const loadDashboardData = async () => {
      const [summaryResult, pendingResult, outletsResult] = await Promise.allSettled([
        fetchDashboardSummary(),
        fetchOrders('PENDING'),
        fetchOutlets(),
      ]);
      if (!isMounted) return;

      const summary = summaryResult.value;
      const pending = pendingResult.value;
      setStats({
        pending: summary?.pendingOrders ?? '—',
        partial: summary?.partialOrders ?? '—',
        approved: summary?.approvedOrders ?? '—',
        approvedNotDispatched: summary?.approvedNotDispatched ?? '—',
        deadStock: summary?.deadStockItems ?? '—',
        todaySales: summary ? `${summary.todaySales ?? 0} units` : '—',
        factoryDispatchTrend: summary?.factoryDispatchTrend,
      });
      setPendingOrders(Array.isArray(pending) ? pending : pending?.orders || []);
      setOutlets(outletsResult.value?.outlets || []);
      setLoading(false);
    };
    
    loadDashboardData();
    return () => { isMounted = false; };
  }, []);

  if (loading) return <LoadingState message="Loading dashboard KPIs..." />;

  const kpis = [
    { label: 'Pending Orders', value: stats.pending, icon: <Package size={24} />, color: 'var(--color-orange)' },
    { label: 'Partially Approved', value: stats.partial, icon: <AlertTriangle size={24} />, color: 'var(--color-yellow)' },
    { label: 'Approved Orders', value: stats.approved, icon: <CheckCircle size={24} />, color: 'var(--color-green)' },
    { label: 'Ready for Dispatch', value: stats.approvedNotDispatched, icon: <Truck size={24} />, color: 'var(--color-primary)' },
    { label: 'Dead Stock Items', value: stats.deadStock, icon: <Package size={24} />, color: 'var(--color-red)' },
    { label: 'Today Sales', value: stats.todaySales, icon: <DollarSign size={24} />, color: 'var(--color-text-main)' },
  ];

  return (
    <div className="dashboard">
      <div className="kpi-grid">
        {kpis.map((kpi, i) => (
          <Card key={i} className="kpi-card">
            <CardContent className="kpi-content">
              <div className="kpi-info">
                <span className="kpi-label">{kpi.label}</span>
                <span className="kpi-value">{kpi.value}</span>
              </div>
              <div className="kpi-icon" style={{ color: kpi.color, backgroundColor: `${kpi.color}15` }}>
                {kpi.icon}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="charts-grid">
        <Card className="chart-card">
          <CardHeader title="Factory dispatch (last 7 days)" />
          <CardContent>
            {stats.factoryDispatchTrend ? (
              <>
                <p className="dispatch-chart-total">
                  <strong>{unitFormat.format(stats.factoryDispatchTrend.reduce((total, day) => total + day.units, 0))}</strong>
                  {' '}units recorded leaving the factory
                </p>
                <div className="chart-container">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={stats.factoryDispatchTrend}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--color-border)" />
                      <XAxis dataKey="date" tickFormatter={dayLabel} axisLine={false} tickLine={false} tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} />
                      <YAxis width={44} allowDecimals={false} domain={[0, maximum => Math.max(1, maximum)]} axisLine={false} tickLine={false} tick={{ fill: 'var(--color-text-muted)', fontSize: 12 }} />
                      <Tooltip labelFormatter={dayLabel} formatter={units => [unitFormat.format(units), 'Units dispatched']}
                        contentStyle={{ backgroundColor: 'var(--color-surface)', borderRadius: '8px', border: 'none' }} />
                      <Bar dataKey="units" fill="var(--color-primary)" radius={[4, 4, 0, 0]} maxBarSize={48} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </>
            ) : (
              <p className="dispatch-chart-total">Factory dispatch quantities are unavailable right now.</p>
            )}
          </CardContent>
        </Card>

        <Card className="chart-card">
          <CardHeader title="Recent Activity" action={<button className="btn-text" onClick={() => navigate('/orders')}>View All</button>} />
          <CardContent>
            <div className="activity-list">
              {pendingOrders.length === 0 ? (
                <div style={{ color: 'var(--color-text-muted)', fontSize: '0.875rem', padding: '1.5rem 0', textAlign: 'center' }}>
                  No pending orders at the moment.
                </div>
              ) : (
                pendingOrders.slice(0, 4).map(o => (
                  <div key={o.orderId || o.id} className="activity-item">
                    <div className="activity-icon" style={{ backgroundColor: 'var(--color-orange)15', color: 'var(--color-orange)' }}>
                      <Package size={16} />
                    </div>
                    <div className="activity-details">
                      <p className="activity-title">
                        Order <strong>{o.orderId || o.id}</strong> from <strong>{outletLabel(o.outletId || o.outlet, outlets)}</strong> is pending approval. {o.isCustomized && <strong style={{ color: 'var(--color-primary)' }}>Customized</strong>}
                      </p>
                      <span className="activity-time">
                        {o.createdAt ? new Date(o.createdAt).toLocaleString() : 'Recent'}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Dashboard;
