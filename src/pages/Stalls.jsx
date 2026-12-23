import { useCallback, useEffect, useState } from 'react';
import { fetchOutlets } from '../api/manager';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { ErrorState, LoadingState } from '../components/ui/StateContainers';
import { Table } from '../components/ui/Table';
import { outletLabel } from '../utils/outlets';

const columns = [
  { key: 'stallName', label: 'Stall name' },
  { key: 'outletId', label: 'Stall code', render: row => <code>{row.outletId}</code> },
  { key: 'linkedOutlet', label: 'Linked outlet' },
];

export default function Stalls() {
  const [stalls, setStalls] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async (signal) => {
    setLoading(true);
    setError('');
    try {
      const { outlets = [] } = await fetchOutlets();
      if (signal?.aborted) return;
      setStalls(outlets.filter(row => row.locationType === 'STALL').map(row => ({
        ...row,
        stallName: row.outletName || row.outletId,
        linkedOutlet: outletLabel(row.linkedOutletId, outlets),
      })));
    } catch {
      if (!signal?.aborted) setError('Unable to load stalls. Try again.');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(controller.signal);
    return () => controller.abort();
  }, [load]);

  return (
    <Card>
      <CardHeader title="Stalls" action={
        <Button variant="secondary" disabled={loading} onClick={() => load()}>Refresh</Button>
      } />
      <CardContent>
        {loading ? <LoadingState message="Loading stalls…" />
          : error ? <ErrorState error={error} onRetry={() => load()} />
          : <Table columns={columns} data={stalls} emptyStateMessage="No stalls are available for your assigned locations." />}
      </CardContent>
    </Card>
  );
}
