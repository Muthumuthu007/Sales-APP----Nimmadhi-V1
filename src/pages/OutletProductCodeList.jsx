import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer } from 'lucide-react';
import api from '../api/axios';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import './OutletProductCodeList.css';

function codeValue(product) {
  return /^\d+$/.test(product.code || '') ? Number(product.code) : Infinity;
}

function CodeSheet({ sheet }) {
  const groups = new Map();
  const ordered = [...sheet.products].sort((a, b) => (
    codeValue(a) - codeValue(b) || a.name.localeCompare(b.name)
  ));
  for (const product of ordered) {
    if (!groups.has(product.groupId)) groups.set(product.groupId, []);
    groups.get(product.groupId).push(product);
  }

  return <>
    <h2>{sheet.outletName} ({sheet.outletId})</h2>
    <p>{ordered.length} products across {groups.size} subgroups</p>
    {ordered.length > 0 ? <table className="outlet-print-codes-table">
      <thead><tr><th scope="col">Code</th><th scope="col">Product</th></tr></thead>
      {[...groups].map(([groupId, products]) => <tbody key={groupId}>
        <tr className="outlet-print-codes-group"><th colSpan={2} scope="rowgroup">{products[0].groupPath}</th></tr>
        {products.map(product => <tr key={product.id}><td>{product.code || '—'}</td><td>{product.name}</td></tr>)}
      </tbody>)}
    </table> : <p>No eligible products in your outlet’s assigned groups.</p>}
  </>;
}

function matchesBranch(path, branch) {
  return branch.every((group, index) => path[index] === group);
}

export default function OutletProductCodeList({ outletId }) {
  const [sheet, setSheet] = useState(null);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const [branch, setBranch] = useState([]);
  const [search, setSearch] = useState('');
  const rows = (sheet?.products || []).map(product => ({
    ...product,
    path: product.groupPath.split(' → '),
  }));
  const levels = [];
  for (let depth = 0; depth <= branch.length; depth += 1) {
    const names = [...new Set(rows
      .filter(product => matchesBranch(product.path, branch.slice(0, depth)))
      .map(product => product.path[depth])
      .filter(Boolean))].sort((a, b) => a.localeCompare(b));
    if (!names.length) break;
    levels.push(names);
  }

  const query = search.trim().toLowerCase();
  const filteredProducts = rows.filter(product => (
    matchesBranch(product.path, branch) &&
    (!query || product.name.toLowerCase().includes(query) || String(product.code || '').startsWith(query))
  ));
  const filteredSheet = sheet && { ...sheet, products: filteredProducts };
  const hasFilters = Boolean(branch.length || query);

  useEffect(() => {
    const controller = new AbortController();
    api.get('/outlet/product-codes', { signal: controller.signal })
      .then(data => {
        if (controller.signal.aborted) return;
        if (data.outletId === outletId) setSheet(data);
        else setError('The active outlet changed. Sign in again to load its product codes.');
      })
      .catch(reason => {
        if (!controller.signal.aborted) setError(reason.response?.data?.error || 'Unable to load product codes.');
      });
    return () => controller.abort();
  }, [outletId, revision]);

  function refresh() {
    setSheet(null);
    setError('');
    setRevision(value => value + 1);
  }

  return <Card>
    <CardHeader title="Outlet Product Codes" action={
      <Button onClick={() => window.print()} disabled={!filteredProducts.length}><Printer size={16} /> Print Code List</Button>
    } />
    <CardContent>
      {error && <p role="alert">{error} <Button variant="secondary" onClick={refresh}>Retry</Button></p>}
      {!error && !sheet && <p role="status">Loading product codes…</p>}
      {sheet?.products.length > 0 && <div className="outlet-print-codes-filters">
        {levels.map((names, depth) => (
          <Select key={depth} label={depth === 0 ? 'Main group' : depth === 1 ? 'Subgroup' : `Subgroup level ${depth}`}
            value={branch[depth] || ''}
            onChange={event => {
              const parent = branch.slice(0, depth);
              setBranch(event.target.value ? [...parent, event.target.value] : parent);
            }}
            options={[{ value: '', label: depth === 0 ? 'All main groups' : 'All subgroups' },
              ...names.map(name => ({ value: name, label: name }))]} />
        ))}
        <Input label="Search products" type="search" placeholder="Search by code or product name"
          value={search} onChange={event => setSearch(event.target.value)} />
        {hasFilters && <Button variant="secondary" onClick={() => { setBranch([]); setSearch(''); }}>Clear filters</Button>}
      </div>}
      {filteredSheet && (hasFilters && filteredProducts.length === 0
        ? <p role="status">No products match your filters.</p>
        : <CodeSheet sheet={filteredSheet} />)}
      {filteredProducts.length > 0 && createPortal(
        <section className="outlet-print-codes-paper"><h1>Outlet Product Codes</h1><CodeSheet sheet={filteredSheet} /></section>,
        document.body,
      )}
    </CardContent>
  </Card>;
}
