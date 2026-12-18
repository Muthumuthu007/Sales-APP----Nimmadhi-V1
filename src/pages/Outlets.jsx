import {outletGroupSelection} from '../utils/outletGroupSelection';
import {isLocationCreateDisabled} from '../utils/locationCreation';
import ProductionGroupChoices from '../components/ProductionGroupChoices';
import {useManagerLocation} from '../context/LocationContext';
import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { isNimmadhiOutlet } from '../utils/outlets';
import { Building2, Crosshair, MapPin, Phone, Plus, Search, Trash2, UsersRound } from 'lucide-react';
import { MapContainer, Marker, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { Input, Select } from '../components/ui/Input';
import { Modal } from '../components/ui/Modal';
import { LoadingState, ErrorState, EmptyState } from '../components/ui/StateContainers';
import { createOutlet, deleteOutlet, fetchOutlets, fetchProductGroups, fetchOutletProductGroups, assignOutletProductGroups, updateOutletRegion } from '../api/employees';
import { getOutletLocation, updateOutletLocation } from '../api/location';
import './Outlets.css';

const emptyForm = { outletId: '', outletName: '', locationType: 'OUTLET', locationName: '', address: '', phone: '', latitude: '', longitude: '' };
const DEFAULT_MAP_CENTER = [13.0827, 80.2707];

const outletMarkerIcon = L.divIcon({
  className: 'outlet-map-marker',
  html: '<span aria-hidden="true">⌖</span>',
  iconSize: [36, 36],
  iconAnchor: [18, 18],
});

function RecenterMap({ coordinates }) {
  const map = useMap();
  useEffect(() => {
    map.flyTo([coordinates.latitude, coordinates.longitude], Math.max(map.getZoom(), 16), { duration: 0.45 });
  }, [coordinates.latitude, coordinates.longitude, map]);
  return null;
}

function DraggableLocationMarker({ coordinates, onChange }) {
  const markerHandlers = useMemo(() => ({
    dragend(event) {
      const next = event.target.getLatLng();
      onChange({ latitude: next.lat, longitude: next.lng });
    },
  }), [onChange]);
  useMapEvents({
    click(event) {
      onChange({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    },
  });
  return <Marker position={[coordinates.latitude, coordinates.longitude]} icon={outletMarkerIcon} draggable eventHandlers={markerHandlers} />;
}

const Outlets = () => {
  const [outlets, setOutlets] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [outletToDelete, setOutletToDelete] = useState(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [productGroups, setProductGroups] = useState([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState([]);
  const [groupsLoading, setGroupsLoading] = useState(true);
  const [groupOutlet, setGroupOutlet] = useState(null);
  const [groupAccess, setGroupAccess] = useState(null);
  const [newGroupIds, setNewGroupIds] = useState([]);
  const [groupBusy, setGroupBusy] = useState(false);
  const [groupError, setGroupError] = useState('');
  const [groupSearch, setGroupSearch] = useState('');
  const groupSearchTerms = groupSearch.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const matchingGroups = (groupAccess?.groups || []).filter((group) => {
    if (group.groupKind === 'MAIN') return false;
    const label = `${group.groupPath || ''} ${group.groupName || ''} ${group.mainGroupName || ''}`.toLowerCase();
    return groupSearchTerms.every((term) => label.includes(term));
  });
  const openGroupAssignment = async (outlet) => {
    setGroupSearch('');
    setGroupOutlet(outlet); setGroupAccess(null); setNewGroupIds([]); setGroupError(''); setGroupBusy(true);
    try { const access=await fetchOutletProductGroups(outlet.outletId); setGroupAccess(access);setNewGroupIds(outletGroupSelection(access)); }
    catch (err) { setGroupError(err.response?.data?.error || 'Unable to load product groups. Please reopen and try again.'); }
    finally { setGroupBusy(false); }
  };
  const saveGroupAssignment = async () => {
    if(!groupAccess){setGroupError('Reopen this outlet to load its product groups before saving.');return;}
    const selected=outletGroupSelection(groupAccess,newGroupIds);
    if(!selected.length){setGroupError('Keep at least one product group selected.');return;}
    setGroupBusy(true); setGroupError('');
    try {
      await assignOutletProductGroups(groupOutlet.outletId, selected, groupAccess.productAccessVersion);
      setSuccess(`Product groups assigned to ${groupOutlet.outletName || groupOutlet.outletId}.`);
      setGroupOutlet(null); await loadOutlets();
    } catch (err) { setGroupError(err.response?.data?.error || err.message || 'Unable to save product group assignments.'); }
    finally { setGroupBusy(false); }
  };
  const {refreshLocations}=useManagerLocation();
  const [regionOutlet,setRegionOutlet]=useState(null), [regionName,setRegionName]=useState(''), [regionSaving,setRegionSaving]=useState(false), [regionError,setRegionError]=useState('');
  const saveRegion=async()=>{
    setRegionSaving(true);setRegionError('');
    try {await updateOutletRegion(regionOutlet.outletId,regionName.trim());setRegionOutlet(null);await refreshLocations();await loadOutlets();}
    catch(err){setRegionError(err.response?.data?.error || 'Unable to save outlet location.');}
    finally{setRegionSaving(false);}
  };
  const [locationOutlet, setLocationOutlet] = useState(null);
  const [locationLat, setLocationLat] = useState('');
  const [locationLng, setLocationLng] = useState('');
  const [locationSaving, setLocationSaving] = useState(false);
  const [locationDetecting, setLocationDetecting] = useState(false);
  const [locationMessage, setLocationMessage] = useState('');
  const [mapCoordinates, setMapCoordinates] = useState({ latitude: DEFAULT_MAP_CENTER[0], longitude: DEFAULT_MAP_CENTER[1] });
  const [mapSearching, setMapSearching] = useState(false);
  const [mapMessage, setMapMessage] = useState('');

  const loadOutlets = async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetchOutlets();
      setOutlets(response?.outlets || []);
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to load outlets. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { loadOutlets(); }, []);

  useEffect(() => {
    let active = true;
    fetchProductGroups()
      .then((response) => { if (active) setProductGroups((response?.groups || []).filter(group=>group.groupKind!=='MAIN')); })
      .catch(() => { if (active) setError('Unable to load production groups. Please refresh and try again.'); })
      .finally(() => { if (active) setGroupsLoading(false); });
    return () => { active = false; };
  }, []);

  const update = (field) => (event) => setForm((current) => ({ ...current, [field]: event.target.value }));

  const toggleProductGroup = (groupId) => {
    setSelectedGroupIds((current) => current.includes(groupId)
      ? current.filter((id) => id !== groupId)
      : [...current, groupId]);
  };

  const findAddressOnMap = async () => {
    const query = form.address.trim() || form.outletName.trim();
    if (!query) { setMapMessage('Enter an outlet name or address first.'); return; }
    setMapSearching(true);
    setMapMessage('Searching for the location…');
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(query)}`);
      const results = await response.json();
      if (!results.length) { setMapMessage('Location not found. Add more detail such as city or area, then search again.'); return; }
      const result = results[0];
      setMapCoordinates({ latitude: Number(result.lat), longitude: Number(result.lon) });
      setMapMessage('Location found. Drag the pin or click the exact storefront, then confirm the pin.');
    } catch {
      setMapMessage('Unable to search the map right now. Check your connection and try again.');
    } finally { setMapSearching(false); }
  };

  const confirmMapLocation = () => {
    setForm((current) => ({
      ...current,
      latitude: mapCoordinates.latitude.toFixed(6),
      longitude: mapCoordinates.longitude.toFixed(6),
    }));
    setMapMessage(`Location confirmed: ${mapCoordinates.latitude.toFixed(6)}, ${mapCoordinates.longitude.toFixed(6)}. This will be the 100 m attendance boundary.`);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.outletId.trim() || !form.outletName.trim()) {
      setError('Enter both an Outlet ID and outlet name.');
      return;
    }
    if (form.locationType === 'OUTLET' && !selectedGroupIds.length) {
      setError('Select at least one production group this outlet is allowed to order.');
      return;
    }
    if (!form.latitude || !form.longitude) {
      setError('Find the outlet on the map and confirm its pin before creating the outlet.');
      return;
    }
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const result = await createOutlet({
        outletId: form.outletId.trim().toUpperCase(),
        outletName: form.outletName.trim(),
        locationType: form.locationType,
        locationName: form.locationName.trim(),
        address: form.address.trim(),
        phone: form.phone.trim(),
        allowedGroupIds: form.locationType === 'GODOWN' ? [] : selectedGroupIds,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
      });
      await refreshLocations();
      setSuccess(`${result?.outlet?.outletName || form.outletName} created. You can now create ${form.locationType === 'GODOWN' ? 'a godown' : 'employee'} login(s) for this location.`);
      setForm(emptyForm);
      setSelectedGroupIds([]);
      setMapCoordinates({ latitude: DEFAULT_MAP_CENTER[0], longitude: DEFAULT_MAP_CENTER[1] });
      setMapMessage('');
      await loadOutlets();
    } catch (requestError) {
      setError(requestError.response?.data?.error || requestError.response?.data?.outletId?.[0] || 'Unable to create the outlet.');
    } finally {
      setSaving(false);
    }
  };

  const openDeleteConfirmation = (outlet) => {
    setError('');
    setSuccess('');
    setDeleteConfirmation('');
    setOutletToDelete(outlet);
  };

  const handleDelete = async () => {
    if (!outletToDelete || deleteConfirmation.trim().toUpperCase() !== outletToDelete.outletId.toUpperCase()) return;
    setDeleting(true);
    setError('');
    try {
      const result = await deleteOutlet(outletToDelete.outletId);
      setSuccess(`${outletToDelete.outletName || outletToDelete.outletId} deleted. ${result?.deletedEmployeeLogins || 0} employee login(s) and ${result?.deletedHrRecords || 0} HR record(s) were removed.`);
      setOutletToDelete(null);
      setDeleteConfirmation('');
      await loadOutlets();
    } catch (requestError) {
      setError(requestError.response?.data?.error || 'Unable to delete the outlet.');
    } finally {
      setDeleting(false);
    }
  };

  const openLocation = async (outlet) => {
    setLocationOutlet(outlet); setLocationMessage(''); setLocationLat(''); setLocationLng('');
    try {
      const data = await getOutletLocation(outlet.outletId);
      setLocationLat(data?.latitude ?? ''); setLocationLng(data?.longitude ?? '');
    } catch (requestError) { setLocationMessage(requestError.response?.data?.error || 'Unable to load the saved location.'); }
  };

  const detectLocation = () => {
    if (!navigator.geolocation) { setLocationMessage('This browser does not support location detection.'); return; }
    setLocationDetecting(true); setLocationMessage('');
    navigator.geolocation.getCurrentPosition((position) => { setLocationLat(String(position.coords.latitude)); setLocationLng(String(position.coords.longitude)); setLocationDetecting(false); }, (geoError) => { setLocationMessage(geoError.code === geoError.PERMISSION_DENIED ? 'Allow location access in the browser, then try again.' : 'Unable to detect this location.'); setLocationDetecting(false); }, { enableHighAccuracy: true, timeout: 10000 });
  };

  const saveLocation = async () => {
    const latitude = Number(locationLat); const longitude = Number(locationLng);
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 || !Number.isFinite(longitude) || longitude < -180 || longitude > 180) { setLocationMessage('Enter valid latitude and longitude values.'); return; }
    setLocationSaving(true); setLocationMessage('');
    try { await updateOutletLocation(locationOutlet.outletId, { latitude, longitude }); setLocationMessage('Attendance location saved. Employees must be within 100 metres to mark present.'); await loadOutlets(); }
    catch (requestError) { setLocationMessage(requestError.response?.data?.error || 'Unable to save the attendance location.'); }
    finally { setLocationSaving(false); }
  };

  return (
    <main className="outlets-page">
      <section className="outlets-intro">
        <div className="outlets-intro-icon"><Building2 size={22} /></div>
        <div><p className="outlets-eyebrow">Outlet administration</p><h2>Outlets</h2><p>Create an outlet once, then assign employees, orders, load plans, and dispatches to it.</p></div>
      </section>
      <div className="outlets-layout">
        <Card className="outlets-create-card">
          <CardHeader title={form.locationType === 'GODOWN' ? 'Create godown' : 'Create outlet'} />
          <CardContent>
            {error && <div className="outlets-alert outlets-alert-error" role="alert">{error}</div>}
            {success && <div className="outlets-alert outlets-alert-success" role="status">{success}</div>}
            <form className="outlets-form" onSubmit={handleSubmit}>
              <Input label={form.locationType === 'GODOWN' ? 'Godown ID' : 'Outlet ID'} placeholder="e.g. OUT010" value={form.outletId} onChange={update('outletId')} disabled={saving} />
              <Input label={form.locationType === 'GODOWN' ? 'Godown name' : 'Outlet name'} placeholder="e.g. Chennai Silks – Thiruvallur" value={form.outletName} onChange={update('outletName')} disabled={saving} />
              <Input label="Location (city / region)" placeholder="e.g. Chennai or Madurai" value={form.locationName} onChange={update('locationName')} disabled={saving} maxLength={80} />
              <Select label="Location type" value={form.locationType} onChange={update('locationType')} disabled={saving} options={[{ value: 'OUTLET', label: 'Outlet' }, { value: 'GODOWN', label: 'Godown' }]} />
              {form.locationType === 'OUTLET' && <section className="outlets-product-access" aria-labelledby="product-access-title">
                <div className="outlets-product-access-heading"><div><span id="product-access-title">Product access</span><small>Select the production groups this outlet can view and order.</small></div><strong>{selectedGroupIds.length} selected</strong></div>
                {groupsLoading ? <p className="outlets-product-access-loading">Loading production groups…</p> : <div className="outlets-product-groups">
                  <ProductionGroupChoices groups={productGroups} renderGroup={(group) => <label key={group.groupId} className={`outlets-product-group ${selectedGroupIds.includes(group.groupId) ? 'selected' : ''}`}><input type="checkbox" checked={selectedGroupIds.includes(group.groupId)} onChange={() => toggleProductGroup(group.groupId)} disabled={saving} /><span>{group.groupPath || group.groupName}</span></label>} />
                </div>}
              </section>}
              <div className="outlet-address-map">
                <Input label="Address" placeholder="e.g. Saravana Stores Porur, Chennai" value={form.address} onChange={update('address')} disabled={saving || mapSearching} />
                <Button type="button" variant="secondary" onClick={findAddressOnMap} disabled={saving || mapSearching}><Search size={16} />{mapSearching ? 'Searching…' : 'Find on map'}</Button>
                <div className="outlet-map-help"><MapPin size={16} /><span>Search the address, then drag the pin or click the exact storefront location.</span></div>
                <div className="outlet-location-map" aria-label="Outlet location picker">
                  <MapContainer center={DEFAULT_MAP_CENTER} zoom={12} scrollWheelZoom className="outlet-leaflet-map">
                    <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                    <RecenterMap coordinates={mapCoordinates} />
                    <DraggableLocationMarker coordinates={mapCoordinates} onChange={setMapCoordinates} />
                  </MapContainer>
                </div>
                <div className="outlet-map-actions"><span>{mapMessage || 'No pin confirmed yet.'}</span><Button type="button" variant="primary" onClick={confirmMapLocation} disabled={saving}><Crosshair size={16} />Confirm pin & save coordinates</Button></div>
                {form.latitude && form.longitude && <p className="outlet-map-confirmed">Saved coordinates: {form.latitude}, {form.longitude}</p>}
              </div>
              <Input label="Phone (optional)" placeholder="Store contact number" value={form.phone} onChange={update('phone')} disabled={saving} />
              <Button type="submit" variant="primary" className="outlets-submit" disabled={isLocationCreateDisabled({saving, locationType: form.locationType, groupsLoading, selectedGroupIds})}><Plus size={18} />{saving ? 'Creating…' : form.locationType === 'GODOWN' ? 'Confirm & create godown' : 'Create outlet'}</Button>
            </form>
          </CardContent>
        </Card>
        <aside className="outlets-guidance">
          <UsersRound size={21} /><h3>Next step: assign staff</h3>
          <p>After creating the outlet, use Create User to add employee logins under the correct outlet.</p>
          <Link to="/create-user" className="outlets-link">Create employee login</Link>
        </aside>
      </div>
      <Card>
        <CardHeader title={`Registered outlets (${outlets.length})`} />
        <CardContent>
          {loading ? <LoadingState /> : error && !outlets.length ? <ErrorState error={error} onRetry={loadOutlets} /> : !outlets.length ? <EmptyState title="No outlets created yet." /> : (
            <div className="outlet-directory">
              {outlets.map((outlet) => <article className="outlet-directory-card" key={outlet.outletId}>
                <div className="outlet-directory-header"><span>{outlet.outletId}</span><Building2 size={19} /></div>
                <h3>{isNimmadhiOutlet(outlet) ? `NIMMADHI Outlet — ${outlet.outletName || outlet.outletId}` : (outlet.outletName || outlet.outletId)}</h3>
                <p><MapPin size={15} />{outlet.address || 'Address not added'}</p>
                <p>Location: {outlet.locationName || 'Unassigned'}</p>
                <p><Phone size={15} />{outlet.phone || 'Phone not added'}</p>
                <div className="outlet-card-actions"><Button variant="secondary" onClick={()=>{setRegionOutlet(outlet);setRegionName(outlet.locationName || '');setRegionError('');}}>Assign location</Button><Button variant="secondary" onClick={() => openGroupAssignment(outlet)}><Plus size={16} />Assign product groups</Button><Button variant="secondary" className="outlet-location-button" onClick={() => openLocation(outlet)}><MapPin size={16} />Attendance location</Button><Button variant="secondary" className="outlet-delete-button" onClick={() => openDeleteConfirmation(outlet)}><Trash2 size={16} />Delete outlet</Button></div>
              </article>)}
            </div>
          )}
        </CardContent>
      </Card>
      <Modal isOpen={Boolean(groupOutlet)} onClose={() => !groupBusy && setGroupOutlet(null)} title={`Assign product groups — ${groupOutlet?.outletName || groupOutlet?.outletId || ''}`}>
        <p>Check groups to allow this outlet to use them. Uncheck groups to remove access for new orders. Existing orders and stock records remain unchanged. Keep at least one group selected.</p>
        {groupError && <div className="outlets-alert" role="alert">{groupError}</div>}
        {groupBusy && !groupAccess && <p>Loading product groups…</p>}
        {groupAccess?.unrestricted && <p>{groupAccess.canConfigureGodown ? 'This godown currently has access to all groups. Select the groups to assign; saving will limit its product list to those groups.' : 'This location currently has access to all product groups. Uncheck the groups you want to remove.'}</p>}
        {groupAccess && <Input label="Search product groups" type="search" placeholder="Search group or subgroup name"
          value={groupSearch} onChange={(event) => setGroupSearch(event.target.value)} />}
        {groupAccess && groupSearchTerms.length > 0 && matchingGroups.length === 0 &&
          <p role="status">No groups match your search.</p>}
        <div className="outlets-product-groups">
          <ProductionGroupChoices groups={matchingGroups} renderGroup={(group) => {
            const assigned = groupAccess.allowedGroupIds.includes(group.groupId);
            const checked = newGroupIds.includes(group.groupId);
            return <label key={group.groupId} className={`outlets-product-group ${checked ? 'selected' : ''}`}>
              <input type="checkbox" checked={checked} disabled={groupBusy} onChange={() => setNewGroupIds((ids) => ids.includes(group.groupId) ? ids.filter((id) => id !== group.groupId) : [...ids, group.groupId])} />
              <span>{group.groupPath || group.groupName}{assigned ? ' (Already assigned)' : ''}</span>
            </label>;
          }} />
        </div>
        <div className="outlet-delete-actions"><Button variant="secondary" onClick={() => setGroupOutlet(null)} disabled={groupBusy}>Close</Button><Button variant="primary" onClick={saveGroupAssignment} disabled={groupBusy || !newGroupIds.length}>{groupBusy && groupAccess ? 'Saving…' : `Save ${newGroupIds.length} selected groups`}</Button></div>
      </Modal>
      <Modal isOpen={Boolean(outletToDelete)} onClose={() => !deleting && setOutletToDelete(null)} title="Delete outlet and employees">
        <p className="outlet-delete-warning">This permanently deletes <strong>{outletToDelete?.outletName || outletToDelete?.outletId}</strong>, every employee login assigned to it, and all its HR/attendance records.</p>
        <p className="outlet-delete-preserved">Orders, load plans, dispatch, sales, and stock history are kept for audit.</p>
        <Input label={`Type ${outletToDelete?.outletId || 'the Outlet ID'} to confirm`} value={deleteConfirmation} onChange={(event) => setDeleteConfirmation(event.target.value)} disabled={deleting} />
        <div className="outlet-delete-actions"><Button variant="secondary" onClick={() => setOutletToDelete(null)} disabled={deleting}>Cancel</Button><Button variant="danger" onClick={handleDelete} disabled={deleting || deleteConfirmation.trim().toUpperCase() !== outletToDelete?.outletId?.toUpperCase()}>{deleting ? 'Deleting…' : 'Delete outlet and employees'}</Button></div>
      </Modal>
      <Modal isOpen={Boolean(regionOutlet)} onClose={()=>!regionSaving && setRegionOutlet(null)} title={`Location · ${regionOutlet?.outletName || ''}`}>
        <Input label="City / region" value={regionName} onChange={event=>setRegionName(event.target.value)} placeholder="Chennai, Madurai, or another location" maxLength={80} disabled={regionSaving} />
        <p>This groups the outlet in location filters. Leaving it blank places the outlet under Unassigned.</p>
        {regionError && <p role="alert">{regionError}</p>}
        <Button onClick={saveRegion} disabled={regionSaving}>{regionSaving?'Saving…':'Save location'}</Button>
      </Modal>
      <Modal isOpen={Boolean(locationOutlet)} onClose={() => !locationSaving && setLocationOutlet(null)} title={`Attendance location — ${locationOutlet?.outletName || locationOutlet?.outletId || ''}`}>
        <p className="outlet-location-note">Save the storefront GPS point while you are at the outlet. Employees can mark attendance only within <strong>100 metres</strong> of this saved point.</p>
        {locationMessage && <div className="outlets-alert">{locationMessage}</div>}
        <div className="outlet-location-inputs"><Input label="Latitude" value={locationLat} onChange={(event) => setLocationLat(event.target.value)} disabled={locationSaving || locationDetecting} /><Input label="Longitude" value={locationLng} onChange={(event) => setLocationLng(event.target.value)} disabled={locationSaving || locationDetecting} /></div>
        <div className="outlet-delete-actions"><Button variant="secondary" onClick={detectLocation} disabled={locationSaving || locationDetecting}>{locationDetecting ? 'Detecting…' : 'Detect current location'}</Button><Button variant="primary" onClick={saveLocation} disabled={locationSaving || locationDetecting || !locationLat || !locationLng}>{locationSaving ? 'Saving…' : 'Save 100 m boundary'}</Button></div>
      </Modal>
    </main>
  );
};

export default Outlets;
