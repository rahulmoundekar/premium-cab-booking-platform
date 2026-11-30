import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Dialog,
  DialogActions, DialogContent, DialogTitle, Divider, Grid, InputAdornment, MenuItem, Paper,
  Stack, Table, TableBody, TableCell, TableContainer, TableHead, TablePagination,
  TableRow, TextField, Typography
} from '@mui/material';
import {
  Add, AssignmentInd, DirectionsCar, EventAvailable, Groups,
  Refresh, Search, Visibility
} from '@mui/icons-material';
import { useLocation } from 'react-router-dom';
import { apiGet, apiWrite, apiErrorMessage, apiValidationErrors } from '../../api/client';
import { useUserState } from '../../context/UserContext';

const FLEET_ROLES = ['ADMIN', 'SUPER_ADMIN', 'FLEET_MANAGER'];
const BOOKING_ROLES = ['ADMIN', 'SUPER_ADMIN', 'FLEET_MANAGER', 'DISPATCHER'];
const BOOKING_STATUSES = [
  'PENDING_CONFIRMATION', 'CONFIRMED', 'REJECTED', 'CANCELLED',
  'ASSIGNED', 'IN_PROGRESS', 'COMPLETED'
];

const labelize = (value) => String(value || '—').replaceAll('_', ' ').toLowerCase()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata'
  }).format(date);
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium', timeZone: 'Asia/Kolkata'
  }).format(date);
};

const formatMoney = (amount, currency) => {
  if (amount === null || amount === undefined) return '—';
  const code = currency || 'INR';
  try {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency', currency: code, maximumFractionDigits: 2
    }).format(Number(amount));
  } catch {
    return String(amount) + ' ' + code;
  }
};

const getBooking = (item) => item?.booking || item || {};
const getJourney = (item) => getBooking(item)?.quote?.journey || {};
const getPlaces = (item) => (getJourney(item).locations || [])
  .map((place) => place?.formattedAddress)
  .filter(Boolean);

const getRouteLabel = (item) => {
  const places = getPlaces(item);
  if (!places.length) return getJourney(item).originCity || 'Route not supplied';
  if (places.length === 1) return places[0];
  return places[0] + ' → ' + places[places.length - 1];
};

const statusColor = (status) => {
  if (['COMPLETED', 'CONFIRMED', 'ASSIGNED', 'AVAILABLE', 'VERIFIED', 'ACTIVE'].includes(status)) return 'success';
  if (['PENDING_CONFIRMATION', 'PENDING', 'ON_BREAK', 'IN_PROGRESS', 'MAINTENANCE'].includes(status)) return 'warning';
  if (['REJECTED', 'CANCELLED', 'SUSPENDED', 'RETIRED', 'LOCKED'].includes(status)) return 'error';
  return 'default';
};

function StatusChip({ status }) {
  return <Chip size="small" color={statusColor(status)} label={labelize(status)} variant="outlined" />;
}

function PageHeading({ title, description, onRefresh, refreshing, action }) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between"
      alignItems={{ xs: 'stretch', sm: 'center' }} spacing={2} sx={{ mb: 3 }}>
      <Box>
        <Typography variant="h4" fontWeight={750}>{title}</Typography>
        <Typography color="text.secondary" sx={{ mt: 0.5 }}>{description}</Typography>
      </Box>
      <Stack direction="row" spacing={1} alignItems="center">
        {action}
        <Button variant="outlined" startIcon={refreshing ? <CircularProgress size={16} /> : <Refresh />}
          onClick={onRefresh} disabled={refreshing}>Refresh</Button>
      </Stack>
    </Stack>
  );
}

function MetricCard({ label, value, note, icon }) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="center">
          <Typography variant="body2" color="text.secondary">{label}</Typography>
          <Box sx={{ color: 'primary.main', display: 'flex' }}>{icon}</Box>
        </Stack>
        <Typography variant="h3" fontWeight={750} sx={{ my: 1 }}>{value}</Typography>
        <Typography variant="caption" color="text.secondary">{note}</Typography>
      </CardContent>
    </Card>
  );
}

function BookingTable({ items, onOpen, dense = false }) {
  if (!items.length) {
    return <Box sx={{ py: 5, textAlign: 'center' }}>
      <Typography color="text.secondary">No bookings match this view.</Typography>
    </Box>;
  }
  return (
    <TableContainer>
      <Table size={dense ? 'small' : 'medium'}>
        <TableHead>
          <TableRow>
            <TableCell>Booking reference</TableCell>
            <TableCell>Service</TableCell>
            <TableCell>Route</TableCell>
            <TableCell>Departure</TableCell>
            <TableCell>Fare</TableCell>
            <TableCell>Status</TableCell>
            <TableCell align="right">Action</TableCell>
          </TableRow>
        </TableHead>
        <TableBody>
          {items.map((item) => {
            const booking = getBooking(item);
            const quote = booking.quote || {};
            return (
              <TableRow hover key={booking.id || booking.bookingReference}>
                <TableCell>
                  <Typography fontWeight={700} variant="body2">{booking.bookingReference || '—'}</Typography>
                  <Typography variant="caption" color="text.secondary">{booking.id || ''}</Typography>
                </TableCell>
                <TableCell>{labelize(getJourney(item).serviceType)}</TableCell>
                <TableCell sx={{ minWidth: 180, maxWidth: 280 }}>{getRouteLabel(item)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatDateTime(getJourney(item).departureAt)}</TableCell>
                <TableCell sx={{ whiteSpace: 'nowrap' }}>{formatMoney(quote.fare?.totalAmount, quote.fare?.currency)}</TableCell>
                <TableCell><StatusChip status={booking.status} /></TableCell>
                <TableCell align="right">
                  <Button size="small" startIcon={<Visibility />} onClick={() => onOpen(item)}>View</Button>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
  );
}

function defaultReservationEnd(item) {
  const booking = getBooking(item);
  const quote = booking.quote || {};
  const journey = quote.journey || {};
  if (!journey.departureAt) return '';
  let seconds = Number(journey.durationSeconds || 0);
  if (journey.serviceType === 'LOCAL_RENTAL') {
    seconds = Number(quote.rentalHours || 0) * 3600;
  }
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const date = new Date(new Date(journey.departureAt).getTime() + seconds * 1000);
  if (Number.isNaN(date.getTime())) return '';
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 16);
}

function BookingDetailsDialog({ item, open, onClose, onChanged }) {
  const booking = getBooking(item);
  const journey = booking.quote?.journey || {};
  const quote = booking.quote || {};
  const [reservedUntil, setReservedUntil] = useState('');
  const [vehicles, setVehicles] = useState([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState('');
  const [drivers, setDrivers] = useState([]);
  const [selectedDriverId, setSelectedDriverId] = useState('');
  const [assignment, setAssignment] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState('');
  const [actionNotice, setActionNotice] = useState('');

  useEffect(() => {
    if (!open || !item) return;
    setReservedUntil(defaultReservationEnd(item));
    setVehicles([]);
    setSelectedVehicleId('');
    setDrivers([]);
    setSelectedDriverId('');
    setAssignment(null);
    setRejectReason('');
    setActionError('');
    setActionNotice('');
  }, [open, booking.id]);

  useEffect(() => {
    if (!open || !booking.id || !['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'].includes(booking.status)) return;
    let active = true;
    apiGet('/admin/bookings/' + booking.id + '/driver-assignment')
      .then((value) => { if (active) setAssignment(value); })
      .catch((error) => { if (active) setActionError(apiErrorMessage(error)); });
    return () => { active = false; };
  }, [open, booking.id, booking.status]);

  const runMutation = async (operation, successMessage) => {
    setBusy(true);
    setActionError('');
    setActionNotice('');
    try {
      await operation();
      setActionNotice(successMessage);
      await onChanged();
      onClose();
    } catch (error) {
      setActionError(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const findVehicles = async () => {
    if (!reservedUntil) {
      setActionError('Choose the reservation end date and time first.');
      return;
    }
    setBusy(true);
    setActionError('');
    setActionNotice('');
    setVehicles([]);
    setSelectedVehicleId('');
    try {
      const end = new Date(reservedUntil);
      if (Number.isNaN(end.getTime())) throw new Error('Enter a valid reservation end date and time.');
      const url = '/admin/bookings/' + booking.id + '/available-vehicles?reservedUntilAt='
        + encodeURIComponent(end.toISOString());
      const rows = await apiGet(url);
      setVehicles(Array.isArray(rows) ? rows : []);
      if (!rows?.length) setActionNotice('No eligible vehicle is available for this category, city and time window.');
    } catch (error) {
      setActionError(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const confirmBooking = () => {
    if (!selectedVehicleId || !reservedUntil) {
      setActionError('Select an available vehicle and reservation end time.');
      return;
    }
    const end = new Date(reservedUntil);
    if (Number.isNaN(end.getTime())) {
      setActionError('Enter a valid reservation end date and time.');
      return;
    }
    runMutation(() => apiWrite('/admin/bookings/' + booking.id + '/confirm', 'POST', {
      vehicleId: selectedVehicleId,
      reservedUntilAt: end.toISOString()
    }), 'Booking confirmed and vehicle reserved.');
  };

  const rejectBooking = () => {
    if (rejectReason.trim().length < 5) {
      setActionError('Enter a rejection reason containing at least 5 characters.');
      return;
    }
    runMutation(() => apiWrite('/admin/bookings/' + booking.id + '/reject', 'POST', {
      reason: rejectReason.trim()
    }), 'Booking rejected.');
  };

  const loadDrivers = async () => {
    setBusy(true);
    setActionError('');
    setDrivers([]);
    setSelectedDriverId('');
    try {
      const rows = await apiGet('/admin/bookings/' + booking.id + '/available-drivers');
      setDrivers(Array.isArray(rows) ? rows : []);
      if (!rows?.length) setActionNotice('No verified and available driver matches this booking right now.');
    } catch (error) {
      setActionError(apiErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const assignDriver = () => {
    if (!selectedDriverId) {
      setActionError('Select a driver before assigning.');
      return;
    }
    runMutation(() => apiWrite('/admin/bookings/' + booking.id + '/assign-driver', 'POST', {
      driverProfileId: selectedDriverId
    }), 'Driver assigned to booking.');
  };

  const places = getPlaces(item);
  const distanceKm = Number(journey.distanceMeters || 0) / 1000;

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="md">
      <DialogTitle>
        <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1}>
          <Box>
            <Typography variant="h6" fontWeight={750}>{booking.bookingReference || 'Booking details'}</Typography>
            <Typography variant="caption" color="text.secondary">{booking.id}</Typography>
          </Box>
          <StatusChip status={booking.status} />
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        {actionError && <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert>}
        {actionNotice && <Alert severity="info" sx={{ mb: 2 }}>{actionNotice}</Alert>}
        <Grid container spacing={2}>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography variant="overline" color="text.secondary">Journey</Typography>
            <Typography fontWeight={650}>{labelize(journey.serviceType)} · {journey.originCity || '—'}</Typography>
            <Typography sx={{ mt: 0.5 }}>{places.length ? places.join(' → ') : 'Location details unavailable'}</Typography>
            <Typography color="text.secondary" variant="body2" sx={{ mt: 1 }}>
              Departure: {formatDateTime(journey.departureAt)}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              Distance: {distanceKm > 0 ? distanceKm.toFixed(1) + ' km' : '—'} ·
              Duration: {journey.durationSeconds > 0 ? Math.round(journey.durationSeconds / 60) + ' min' : '—'}
            </Typography>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <Typography variant="overline" color="text.secondary">Quote snapshot</Typography>
            <Typography fontWeight={650}>{quote.rateCard?.vehicleCategoryCode || 'Vehicle category unavailable'}</Typography>
            <Typography variant="h5" fontWeight={750} sx={{ mt: 0.5 }}>
              {formatMoney(quote.fare?.totalAmount, quote.fare?.currency)}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              Created: {formatDateTime(booking.createdAt)}
            </Typography>
            <Typography color="text.secondary" variant="body2">
              Quote expires: {formatDateTime(quote.expiresAt)}
            </Typography>
          </Grid>
          {item?.allocation && (
            <Grid size={12}>
              <Alert severity="success">
                Vehicle reserved: <strong>{item.allocation.vehicleNumber}</strong> ·
                {formatDateTime(item.allocation.reservedFromAt)} to {formatDateTime(item.allocation.reservedUntilAt)}
              </Alert>
            </Grid>
          )}
          {item?.decisionReason && (
            <Grid size={12}>
              <Alert severity="warning">Decision reason: {item.decisionReason}</Alert>
            </Grid>
          )}
        </Grid>

        {booking.status === 'PENDING_CONFIRMATION' && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Confirm booking</Typography>
            <Grid container spacing={2} alignItems="end">
              <Grid size={{ xs: 12, md: 5 }}>
                <TextField fullWidth type="datetime-local" label="Vehicle reserved until"
                  value={reservedUntil} onChange={(event) => setReservedUntil(event.target.value)}
                  InputLabelProps={{ shrink: true }} helperText="Choose an end time that covers the complete journey or rental package." />
              </Grid>
              <Grid size={{ xs: 12, md: 4 }}>
                <TextField fullWidth select label="Available vehicle" value={selectedVehicleId}
                  onChange={(event) => setSelectedVehicleId(event.target.value)} disabled={!vehicles.length}>
                  <MenuItem value="">Select a vehicle</MenuItem>
                  {vehicles.map((vehicle) => (
                    <MenuItem key={vehicle.vehicleId} value={vehicle.vehicleId}>
                      {vehicle.vehicleNumber} · {vehicle.operatingCity}
                    </MenuItem>
                  ))}
                </TextField>
              </Grid>
              <Grid size={{ xs: 12, md: 3 }}>
                <Button fullWidth variant="outlined" onClick={findVehicles} disabled={busy}>
                  Find vehicles
                </Button>
              </Grid>
              <Grid size={12}>
                <Button variant="contained" onClick={confirmBooking} disabled={busy || !selectedVehicleId}>
                  Confirm and reserve vehicle
                </Button>
              </Grid>
            </Grid>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Reject booking</Typography>
            <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="flex-start">
              <TextField fullWidth multiline minRows={2} label="Rejection reason (5–500 characters)"
                value={rejectReason} onChange={(event) => setRejectReason(event.target.value)} />
              <Button color="error" variant="outlined" onClick={rejectBooking}
                disabled={busy || rejectReason.trim().length < 5}>Reject booking</Button>
            </Stack>
          </>
        )}

        {booking.status === 'CONFIRMED' && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Driver assignment</Typography>
            <Button variant="outlined" onClick={loadDrivers} disabled={busy}>Find available drivers</Button>
            {drivers.length > 0 && (
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} sx={{ mt: 2 }}>
                <TextField fullWidth select label="Available driver" value={selectedDriverId}
                  onChange={(event) => setSelectedDriverId(event.target.value)}>
                  <MenuItem value="">Select a driver</MenuItem>
                  {drivers.map((driver) => (
                    <MenuItem key={driver.driverProfileId} value={driver.driverProfileId}>
                      {driver.fullName} · {driver.driverCode} · licence to {formatDate(driver.licenseExpiry)}
                    </MenuItem>
                  ))}
                </TextField>
                <Button variant="contained" onClick={assignDriver} disabled={busy || !selectedDriverId}>
                  Assign driver
                </Button>
              </Stack>
            )}
          </>
        )}

        {assignment && (
          <>
            <Divider sx={{ my: 2.5 }} />
            <Typography variant="h6" fontWeight={700} sx={{ mb: 1 }}>Assigned trip</Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography color="text.secondary" variant="caption">Driver</Typography>
                <Typography fontWeight={650}>{assignment.driverCode} · {assignment.driverProfileId}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <Typography color="text.secondary" variant="caption">Vehicle</Typography>
                <Typography fontWeight={650}>{assignment.vehicleNumber || item?.allocation?.vehicleNumber || '—'}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography color="text.secondary" variant="caption">Assigned</Typography>
                <Typography>{formatDateTime(assignment.assignedAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography color="text.secondary" variant="caption">Trip started</Typography>
                <Typography>{formatDateTime(assignment.startedAt)}</Typography>
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Typography color="text.secondary" variant="caption">Trip completed</Typography>
                <Typography>{formatDateTime(assignment.completedAt)}</Typography>
              </Grid>
            </Grid>
          </>
        )}
        {busy && <Box sx={{ display: 'flex', justifyContent: 'center', py: 1 }}><CircularProgress size={22} /></Box>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}

function VehicleCreateDialog({ open, onClose, categories, onCreated }) {
  const [models, setModels] = useState([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    vehicleNumber: '', categoryId: '', modelId: '', passengerCapacity: '',
    luggageCapacity: '', manufactureYear: '', colour: '', operationalCity: 'PUNE'
  });

  const loadModels = async (categoryId) => {
    const category = categories.find((entry) => entry.id === categoryId);
    if (!category) {
      setModels([]);
      return;
    }
    setLoadingModels(true);
    setError('');
    try {
      const rows = await apiGet('/public/fleet/categories/' + encodeURIComponent(category.code) + '/models');
      const list = Array.isArray(rows) ? rows : [];
      setModels(list);
      const first = list[0];
      setForm((current) => ({
        ...current,
        modelId: first?.id || '',
        passengerCapacity: first ? String(Math.min(category.maxPassengers, first.maxPassengers)) : '',
        luggageCapacity: first ? String(Math.min(category.luggagePieces, first.luggagePieces)) : ''
      }));
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
      setModels([]);
    } finally {
      setLoadingModels(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setError('');
    setForm({
      vehicleNumber: '', categoryId: categories[0]?.id || '', modelId: '',
      passengerCapacity: '', luggageCapacity: '', manufactureYear: '',
      colour: '', operationalCity: 'PUNE'
    });
    if (categories[0]?.id) loadModels(categories[0].id);
    else setModels([]);
  }, [open, categories]);

  const selectedCategory = categories.find((entry) => entry.id === form.categoryId);
  const selectedModel = models.find((entry) => entry.id === form.modelId);

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    setError('');
    try {
      await apiWrite('/admin/fleet/vehicles', 'POST', {
        vehicleNumber: form.vehicleNumber.trim(),
        categoryId: form.categoryId,
        modelId: form.modelId,
        passengerCapacity: Number(form.passengerCapacity),
        luggageCapacity: Number(form.luggageCapacity),
        manufactureYear: form.manufactureYear ? Number(form.manufactureYear) : null,
        colour: form.colour.trim() || null,
        operationalCity: form.operationalCity
      });
      await onCreated();
      onClose();
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const changeCategory = (categoryId) => {
    setForm((current) => ({ ...current, categoryId, modelId: '' }));
    loadModels(categoryId);
  };

  const changeModel = (modelId) => {
    const model = models.find((entry) => entry.id === modelId);
    setForm((current) => ({
      ...current,
      modelId,
      passengerCapacity: model && selectedCategory
        ? String(Math.min(selectedCategory.maxPassengers, model.maxPassengers)) : '',
      luggageCapacity: model && selectedCategory
        ? String(Math.min(selectedCategory.luggagePieces, model.luggagePieces)) : ''
    }));
  };

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Register fleet vehicle</DialogTitle>
      <Box component="form" onSubmit={submit}>
        <DialogContent dividers>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          {!categories.length && <Alert severity="warning">No active vehicle categories are available.</Alert>}
          <Grid container spacing={2}>
            <Grid size={12}>
              <TextField fullWidth required label="Registration number" value={form.vehicleNumber}
                onChange={(event) => setForm({ ...form, vehicleNumber: event.target.value })} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth select required label="Vehicle category" value={form.categoryId}
                onChange={(event) => changeCategory(event.target.value)}>
                {categories.map((category) => <MenuItem value={category.id} key={category.id}>{category.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={12}>
              <TextField fullWidth select required label="Vehicle model" value={form.modelId}
                disabled={loadingModels || !models.length}
                onChange={(event) => changeModel(event.target.value)}>
                {models.map((model) => <MenuItem value={model.id} key={model.id}>{model.manufacturer} {model.modelName}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth required type="number" label="Passenger capacity"
                inputProps={{ min: selectedModel?.minPassengers || selectedCategory?.minPassengers || 1,
                  max: selectedModel?.maxPassengers || selectedCategory?.maxPassengers || 99 }}
                value={form.passengerCapacity}
                onChange={(event) => setForm({ ...form, passengerCapacity: event.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth required type="number" label="Luggage capacity"
                inputProps={{ min: 0, max: selectedModel?.luggagePieces ?? selectedCategory?.luggagePieces ?? 99 }}
                value={form.luggageCapacity}
                onChange={(event) => setForm({ ...form, luggageCapacity: event.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth type="number" label="Manufacture year" inputProps={{ min: 1990, max: 2100 }}
                value={form.manufactureYear}
                onChange={(event) => setForm({ ...form, manufactureYear: event.target.value })} />
            </Grid>
            <Grid size={{ xs: 6 }}>
              <TextField fullWidth label="Colour" value={form.colour}
                onChange={(event) => setForm({ ...form, colour: event.target.value })} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth select label="Operating city" value={form.operationalCity}
                onChange={(event) => setForm({ ...form, operationalCity: event.target.value })}>
                <MenuItem value="PUNE">Pune</MenuItem>
                <MenuItem value="MUMBAI">Mumbai</MenuItem>
              </TextField>
            </Grid>
          </Grid>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
            New vehicles are registered as INACTIVE. An authorized fleet manager must make them available after verification.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving || loadingModels || !form.modelId}>
            {saving ? 'Saving…' : 'Register vehicle'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

function DriverCreateDialog({ open, onClose, onCreated }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [form, setForm] = useState({
    email: '', fullName: '', phoneE164: '', initialPassword: '',
    licenseNumber: '', licenseExpiry: '', operatingCity: 'PUNE'
  });

  useEffect(() => {
    if (!open) return;
    setError('');
    setFieldErrors({});
    setForm({
      email: '', fullName: '', phoneE164: '', initialPassword: '',
      licenseNumber: '', licenseExpiry: '', operatingCity: 'PUNE'
    });
  }, [open]);

  const update = (field) => (event) => {
    let value = event.target.value;
    if (field === 'phoneE164') {
      let digits = value.replace(/\\D/g, '');
      if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
      value = digits.slice(0, 10);
    }
    setForm((current) => ({ ...current, [field]: value }));
    setFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
    setError('');
  };

  const submit = async (event) => {
    event.preventDefault();
    if (form.initialPassword.length < 12) {
      setFieldErrors({ initialPassword: 'Initial password must contain at least 12 characters.' });
      setError('');
      return;
    }
    const phoneDigits = form.phoneE164.trim();
    if (phoneDigits && !/^[6-9][0-9]{9}$/.test(phoneDigits)) {
      setFieldErrors({ phoneE164: 'Enter a valid 10-digit Indian mobile number.' });
      setError('');
      return;
    }
    setSaving(true);
    setError('');
    setFieldErrors({});
    try {
      await apiWrite('/admin/drivers', 'POST', {
        ...form,
        email: form.email.trim(),
        fullName: form.fullName.trim(),
        phoneE164: phoneDigits ? '+91' + phoneDigits : null,
        licenseNumber: form.licenseNumber.trim(),
        initialPassword: form.initialPassword
      });
      await onCreated();
      onClose();
    } catch (requestError) {
      const validationErrors = apiValidationErrors(requestError);
      const knownFields = [
        'email', 'fullName', 'phoneE164', 'initialPassword',
        'licenseNumber', 'licenseExpiry', 'operatingCity'
      ];
      const hasFieldErrors = knownFields.some((field) => validationErrors[field]);
      setFieldErrors(validationErrors);
      setError(hasFieldErrors ? '' : apiErrorMessage(requestError));
    } finally {
      setSaving(false);
    }
  };

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} fullWidth maxWidth="sm">
      <DialogTitle>Onboard driver</DialogTitle>
      <Box component="form" onSubmit={submit}>
        <DialogContent dividers>
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Grid container spacing={2}>
            <Grid size={12}>
              <TextField fullWidth required type="email" label="Email" value={form.email} onChange={update('email')}
              error={Boolean(fieldErrors.email)} helperText={fieldErrors.email} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth required label="Full name" value={form.fullName} onChange={update('fullName')}
              error={Boolean(fieldErrors.fullName)} helperText={fieldErrors.fullName} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth type="tel" label="Indian mobile number" placeholder="9876543210"
                value={form.phoneE164} onChange={update('phoneE164')}
                InputProps={{ startAdornment: <InputAdornment position="start">+91</InputAdornment> }}
                inputProps={{ inputMode: 'numeric', maxLength: 10 }}
                error={Boolean(fieldErrors.phoneE164)}
                helperText={fieldErrors.phoneE164 || 'Enter 10 digits. +91 is added automatically.'} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth required type="password" label="Temporary initial password"
                value={form.initialPassword} onChange={update('initialPassword')}
                error={Boolean(fieldErrors.initialPassword)}
                helperText={fieldErrors.initialPassword || "At least 12 characters. Share this securely with the driver; do not send it in plain chat."} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField fullWidth required label="Driving licence number"
                value={form.licenseNumber} onChange={update('licenseNumber')}
                error={Boolean(fieldErrors.licenseNumber)} helperText={fieldErrors.licenseNumber} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6 }}>
              <TextField fullWidth required type="date" label="Licence expiry"
                value={form.licenseExpiry} onChange={update('licenseExpiry')}
                inputProps={{ min: today }} InputLabelProps={{ shrink: true }}
                error={Boolean(fieldErrors.licenseExpiry)} helperText={fieldErrors.licenseExpiry} />
            </Grid>
            <Grid size={12}>
              <TextField fullWidth select label="Operating city" value={form.operatingCity}
                onChange={update('operatingCity')}
                error={Boolean(fieldErrors.operatingCity)} helperText={fieldErrors.operatingCity}>
                <MenuItem value="PUNE">Pune</MenuItem>
                <MenuItem value="MUMBAI">Mumbai</MenuItem>
              </TextField>
            </Grid>
          </Grid>
          <Alert severity="info" sx={{ mt: 2 }}>
            New driver accounts start with PENDING verification and OFFLINE availability. Verify the documents before activating dispatch availability.
          </Alert>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" variant="contained" disabled={saving}>
            {saving ? 'Creating…' : 'Create driver account'}
          </Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

export default function CabOperationsPage({
  title = 'Operations',
  description = 'Manage Suabhi Cab Booking operations.',
  dashboard = false
}) {
  const location = useLocation();
  const { currentUser } = useUserState();
  const roles = currentUser?.roles || [];
  const canManageBookings = roles.some((role) => BOOKING_ROLES.includes(role));
  const canManageFleet = roles.some((role) => FLEET_ROLES.includes(role));
  const route = location.pathname.replace(/^\/app\/?/, '').replace(/\/$/, '');
  const isDashboard = dashboard || route === 'dashboard' || route === '';
  const isFleetView = route === 'fleet/vehicles';
  const isDriverView = route === 'drivers' || route === 'drivers/onboarding';
  const isBookingView = route === 'bookings' || route.startsWith('bookings/');
  const isDispatchView = route.startsWith('dispatch/');
  const needsBookings = isDashboard || isBookingView || isDispatchView;

  const [bookings, setBookings] = useState([]);
  const [vehicles, setVehicles] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [selectedBooking, setSelectedBooking] = useState(null);
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [driverDialogOpen, setDriverDialogOpen] = useState(false);
  const [mutatingKey, setMutatingKey] = useState('');

  const loadData = useCallback(async () => {
    if ((isFleetView || isDriverView) && !canManageFleet) {
      setError('Fleet and driver administration requires ADMIN, SUPER_ADMIN or FLEET_MANAGER access.');
      return;
    }
    setLoading(true);
    setError('');
    const tasks = [];
    if (needsBookings) tasks.push(['bookings', apiGet('/admin/bookings')]);
    if (isFleetView || (isDashboard && canManageFleet)) tasks.push(['vehicles', apiGet('/admin/fleet/vehicles')]);
    if (isDriverView || (isDashboard && canManageFleet)) tasks.push(['drivers', apiGet('/admin/drivers')]);
    if (isFleetView) tasks.push(['categories', apiGet('/public/fleet/categories')]);

    const results = await Promise.all(tasks.map(async ([key, promise]) => {
      try {
        return { key, ok: true, value: await promise };
      } catch (requestError) {
        return { key, ok: false, error: requestError };
      }
    }));

    const failures = [];
    results.forEach((result) => {
      if (!result.ok) {
        failures.push(result.key + ': ' + apiErrorMessage(result.error));
        return;
      }
      if (result.key === 'bookings') setBookings(Array.isArray(result.value) ? result.value : []);
      if (result.key === 'vehicles') setVehicles(Array.isArray(result.value) ? result.value : []);
      if (result.key === 'drivers') setDrivers(Array.isArray(result.value) ? result.value : []);
      if (result.key === 'categories') setCategories(Array.isArray(result.value) ? result.value : []);
    });
    if (failures.length) setError(failures.join(' · '));
    setLoading(false);
  }, [canManageFleet, isDashboard, isDriverView, isFleetView, needsBookings]);

  useEffect(() => { loadData(); }, [loadData]);

  const visibleBookings = useMemo(() => {
    let rows = [...bookings];
    const now = Date.now();
    if (route === 'bookings/upcoming') {
      rows = rows.filter((item) => {
        const booking = getBooking(item);
        const departure = new Date(getJourney(item).departureAt || 0).getTime();
        return departure >= now && !['REJECTED', 'CANCELLED', 'COMPLETED'].includes(booking.status);
      });
    } else if (route === 'bookings/in-progress') {
      rows = rows.filter((item) => getBooking(item).status === 'IN_PROGRESS');
    } else if (route === 'bookings/completed') {
      rows = rows.filter((item) => getBooking(item).status === 'COMPLETED');
    } else if (route === 'bookings/cancellations') {
      rows = rows.filter((item) => ['CANCELLED', 'REJECTED'].includes(getBooking(item).status));
    } else if (route === 'dispatch/board') {
      rows = rows.filter((item) => ['PENDING_CONFIRMATION', 'CONFIRMED'].includes(getBooking(item).status));
    } else if (route === 'dispatch/trips') {
      rows = rows.filter((item) => ['ASSIGNED', 'IN_PROGRESS', 'COMPLETED'].includes(getBooking(item).status));
    }
    if (statusFilter !== 'ALL') rows = rows.filter((item) => getBooking(item).status === statusFilter);
    const query = searchText.trim().toLowerCase();
    if (query) {
      rows = rows.filter((item) => {
        const booking = getBooking(item);
        return [
          booking.bookingReference, booking.status, getJourney(item).originCity,
          getJourney(item).serviceType, getRouteLabel(item)
        ].filter(Boolean).join(' ').toLowerCase().includes(query);
      });
    }
    return rows;
  }, [bookings, route, searchText, statusFilter]);

  const dashboardRecent = useMemo(() => [...bookings]
    .sort((a, b) => new Date(getBooking(b).createdAt || 0) - new Date(getBooking(a).createdAt || 0))
    .slice(0, 8), [bookings]);

  const todayKey = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const bookingsToday = bookings.filter((item) => {
    const createdAt = getBooking(item).createdAt;
    return createdAt && new Date(createdAt).toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' }) === todayKey;
  }).length;
  const pendingBookings = bookings.filter((item) => getBooking(item).status === 'PENDING_CONFIRMATION').length;
  const availableVehicles = vehicles.filter((vehicle) => vehicle.status === 'AVAILABLE').length;
  const availableDrivers = drivers.filter((driver) => driver.availabilityStatus === 'AVAILABLE'
    && driver.verificationStatus === 'VERIFIED' && driver.accountStatus === 'ACTIVE').length;

  const runAction = async (key, request, successMessage) => {
    setMutatingKey(key);
    setError('');
    setNotice('');
    try {
      await request();
      await loadData();
      setNotice(successMessage);
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setMutatingKey('');
    }
  };

  const changeVehicleStatus = (vehicle, status) => runAction(
    vehicle.vehicleId,
    () => apiWrite('/admin/fleet/vehicles/' + vehicle.vehicleId + '/status', 'POST', { status }),
    'Vehicle ' + vehicle.vehicleNumber + ' updated to ' + labelize(status) + '.'
  );

  const changeDriverState = (driver, endpoint, status) => runAction(
    driver.driverProfileId,
    () => apiWrite('/admin/drivers/' + driver.driverProfileId + '/' + endpoint, 'POST', { status }),
    'Driver ' + driver.fullName + ' updated successfully.'
  );

  const pageTitle = isDashboard ? 'Operations Dashboard' : title;
  const pageDescription = isDashboard
    ? 'Pune & Mumbai · Live booking, fleet and driver operations'
    : description;

  if ((isFleetView || isDriverView) && !canManageFleet) {
    return <Box sx={{ p: { xs: 1, md: 2 } }}>
      <PageHeading title={pageTitle} description={pageDescription} onRefresh={loadData} refreshing={loading} />
      <Alert severity="error">{error}</Alert>
    </Box>;
  }

  return (
    <Box sx={{ p: { xs: 1, md: 2 } }}>
      <PageHeading
        title={pageTitle}
        description={pageDescription}
        onRefresh={loadData}
        refreshing={loading}
        action={isFleetView ? <Button variant="contained" startIcon={<Add />}
          onClick={() => setVehicleDialogOpen(true)}>Register vehicle</Button>
          : isDriverView ? <Button variant="contained" startIcon={<Add />}
            onClick={() => setDriverDialogOpen(true)}>Onboard driver</Button> : null}
      />
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="success" sx={{ mb: 2 }} onClose={() => setNotice('')}>{notice}</Alert>}

      {loading && !bookings.length && !vehicles.length && !drivers.length ? (
        <Box sx={{ minHeight: 220, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : null}

      {isDashboard && (
        <>
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
              <MetricCard label="Bookings created today" value={bookingsToday}
                note="Based on booking creation time (India)" icon={<EventAvailable />} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
              <MetricCard label="Awaiting confirmation" value={pendingBookings}
                note="Pending operations decision" icon={<AssignmentInd />} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
              <MetricCard label="Available vehicles" value={canManageFleet ? availableVehicles : '—'}
                note={canManageFleet ? 'Fleet vehicles in AVAILABLE status' : 'Fleet Manager or Admin access required'}
                icon={<DirectionsCar />} />
            </Grid>
            <Grid size={{ xs: 12, sm: 6, xl: 3 }}>
              <MetricCard label="Verified drivers available" value={canManageFleet ? availableDrivers : '—'}
                note={canManageFleet ? 'Active, verified and marked AVAILABLE' : 'Fleet Manager or Admin access required'}
                icon={<Groups />} />
            </Grid>
          </Grid>
          <Paper sx={{ p: { xs: 1, sm: 2 } }}>
            <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={1} sx={{ mb: 2 }}>
              <Box>
                <Typography variant="h6" fontWeight={750}>Recent booking activity</Typography>
                <Typography variant="body2" color="text.secondary">Latest bookings stored by the booking service</Typography>
              </Box>
              <Chip size="small" color="success" variant="outlined" label="Live API data" />
            </Stack>
            {canManageBookings ? <BookingTable items={dashboardRecent} onOpen={setSelectedBooking} dense />
              : <Alert severity="warning">Your role does not have access to booking management.</Alert>}
          </Paper>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 2 }}>
            Revenue and payment KPIs are intentionally omitted until payment and settlement APIs are available.
          </Typography>
        </>
      )}

      {(isBookingView || isDispatchView) && (
        <Paper sx={{ p: { xs: 1, sm: 2 } }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ xs: 'stretch', md: 'center' }}
            justifyContent="space-between" sx={{ mb: 2 }}>
            <TextField size="small" placeholder="Search reference, route or city" value={searchText}
              onChange={(event) => { setSearchText(event.target.value); setPage(0); }}
              InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> }}
              sx={{ minWidth: { xs: '100%', md: 330 } }} />
            <TextField select size="small" label="Status" value={statusFilter}
              onChange={(event) => { setStatusFilter(event.target.value); setPage(0); }}
              sx={{ minWidth: 210 }}>
              <MenuItem value="ALL">All statuses</MenuItem>
              {BOOKING_STATUSES.map((status) => <MenuItem key={status} value={status}>{labelize(status)}</MenuItem>)}
            </TextField>
            <Typography variant="body2" color="text.secondary">{visibleBookings.length} booking(s)</Typography>
          </Stack>
          {canManageBookings ? (
            <>
              <BookingTable items={visibleBookings.slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)}
                onOpen={setSelectedBooking} />
              <TablePagination component="div" count={visibleBookings.length} page={page}
                onPageChange={(_event, nextPage) => setPage(nextPage)}
                rowsPerPage={rowsPerPage}
                onRowsPerPageChange={(event) => { setRowsPerPage(Number(event.target.value)); setPage(0); }}
                rowsPerPageOptions={[10, 25, 50]} />
            </>
          ) : <Alert severity="error">Your role cannot access booking operations.</Alert>}
        </Paper>
      )}

      {isFleetView && (
        <Paper sx={{ p: { xs: 1, sm: 2 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 2 }}>
            <TextField size="small" placeholder="Search registration, model or city" value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> }}
              sx={{ minWidth: { xs: '100%', sm: 340 } }} />
            <Typography color="text.secondary" variant="body2" sx={{ alignSelf: 'center' }}>
              {vehicles.length} registered vehicle(s)
            </Typography>
          </Stack>
          <TableContainer>
            <Table>
              <TableHead><TableRow>
                <TableCell>Vehicle</TableCell><TableCell>Category / model</TableCell>
                <TableCell>City</TableCell><TableCell>Capacity</TableCell>
                <TableCell>Status</TableCell><TableCell>Update status</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {vehicles.filter((vehicle) => [
                  vehicle.vehicleNumber, vehicle.categoryCode, vehicle.modelName, vehicle.operationalCity
                ].join(' ').toLowerCase().includes(searchText.toLowerCase())).map((vehicle) => {
                  const locked = ['RESERVED', 'ON_TRIP', 'RETIRED'].includes(vehicle.status);
                  const options = vehicle.status === 'RETIRED' ? ['RETIRED']
                    : vehicle.status === 'RESERVED' || vehicle.status === 'ON_TRIP' ? [vehicle.status]
                      : ['INACTIVE', 'AVAILABLE', 'MAINTENANCE', 'RETIRED'];
                  return (
                    <TableRow key={vehicle.vehicleId}>
                      <TableCell><Typography fontWeight={700}>{vehicle.vehicleNumber}</Typography>
                        <Typography variant="caption" color="text.secondary">{vehicle.manufactureYear || 'Year n/a'} · {vehicle.colour || 'Colour n/a'}</Typography>
                      </TableCell>
                      <TableCell>{labelize(vehicle.categoryCode)}<Typography variant="caption" display="block" color="text.secondary">{vehicle.manufacturer} {vehicle.modelName}</Typography></TableCell>
                      <TableCell>{labelize(vehicle.operationalCity)}</TableCell>
                      <TableCell>{vehicle.passengerCapacity} seats · {vehicle.luggageCapacity} bags</TableCell>
                      <TableCell><StatusChip status={vehicle.status} /></TableCell>
                      <TableCell sx={{ minWidth: 170 }}>
                        <TextField select size="small" fullWidth value={vehicle.status} disabled={locked || mutatingKey === vehicle.vehicleId}
                          onChange={(event) => changeVehicleStatus(vehicle, event.target.value)}>
                          {options.map((status) => <MenuItem key={status} value={status}>{labelize(status)}</MenuItem>)}
                        </TextField>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!vehicles.length && <TableRow><TableCell colSpan={6} align="center">No fleet vehicles are registered yet.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {isDriverView && (
        <Paper sx={{ p: { xs: 1, sm: 2 } }}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" spacing={2} sx={{ mb: 2 }}>
            <TextField size="small" placeholder="Search driver, email, code or city" value={searchText}
              onChange={(event) => setSearchText(event.target.value)}
              InputProps={{ startAdornment: <Search fontSize="small" sx={{ mr: 1, color: 'text.secondary' }} /> }}
              sx={{ minWidth: { xs: '100%', sm: 340 } }} />
            <Typography color="text.secondary" variant="body2" sx={{ alignSelf: 'center' }}>
              {drivers.length} driver profile(s)
            </Typography>
          </Stack>
          <TableContainer>
            <Table>
              <TableHead><TableRow>
                <TableCell>Driver</TableCell><TableCell>Operating city</TableCell>
                <TableCell>Licence expiry</TableCell><TableCell>Verification</TableCell>
                <TableCell>Availability</TableCell><TableCell>Account</TableCell><TableCell>Actions</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {drivers.filter((driver) => [
                  driver.fullName, driver.email, driver.driverCode, driver.operatingCity, driver.licenseNumber
                ].join(' ').toLowerCase().includes(searchText.toLowerCase())).map((driver) => {
                  let verificationActions = [];
                  if (driver.verificationStatus === 'PENDING') verificationActions = [
                    ['VERIFIED', 'Verify'], ['REJECTED', 'Reject']
                  ];
                  if (driver.verificationStatus === 'VERIFIED') verificationActions = [['SUSPENDED', 'Suspend']];
                  if (driver.verificationStatus === 'SUSPENDED') verificationActions = [
                    ['VERIFIED', 'Reinstate'], ['REJECTED', 'Reject']
                  ];
                  const availabilityActions = driver.availabilityStatus === 'OFFLINE'
                    ? [['AVAILABLE', 'Set available']]
                    : driver.availabilityStatus === 'AVAILABLE'
                      ? [['OFFLINE', 'Set offline'], ['ON_BREAK', 'Break']]
                      : driver.availabilityStatus === 'ON_BREAK'
                        ? [['AVAILABLE', 'Set available'], ['OFFLINE', 'Set offline']] : [];
                  return (
                    <TableRow key={driver.driverProfileId}>
                      <TableCell><Typography fontWeight={700}>{driver.fullName}</Typography>
                        <Typography variant="caption" display="block" color="text.secondary">{driver.email}</Typography>
                        <Typography variant="caption" color="text.secondary">{driver.driverCode} · {driver.licenseNumber}</Typography>
                      </TableCell>
                      <TableCell>{labelize(driver.operatingCity)}</TableCell>
                      <TableCell>{formatDate(driver.licenseExpiry)}</TableCell>
                      <TableCell><StatusChip status={driver.verificationStatus} /></TableCell>
                      <TableCell><StatusChip status={driver.availabilityStatus} /></TableCell>
                      <TableCell><StatusChip status={driver.accountStatus} /></TableCell>
                      <TableCell sx={{ minWidth: 210 }}>
                        <Stack direction="row" gap={0.5} flexWrap="wrap">
                          {verificationActions.map(([status, text]) => (
                            <Button key={status} size="small"
                              color={status === 'REJECTED' || status === 'SUSPENDED' ? 'error' : 'success'}
                              disabled={mutatingKey === driver.driverProfileId}
                              onClick={() => changeDriverState(driver, 'verification', status)}>{text}</Button>
                          ))}
                          {availabilityActions.map(([status, text]) => (
                            <Button key={status} size="small" variant="outlined"
                              disabled={mutatingKey === driver.driverProfileId
                                || (status !== 'OFFLINE' && driver.verificationStatus !== 'VERIFIED')}
                              onClick={() => changeDriverState(driver, 'availability', status)}>{text}</Button>
                          ))}
                          {driver.availabilityStatus === 'ON_TRIP' && <Chip size="small" label="Trip controls availability" />}
                        </Stack>
                      </TableCell>
                    </TableRow>
                  );
                })}
                {!drivers.length && <TableRow><TableCell colSpan={7} align="center">No driver profiles are registered yet.</TableCell></TableRow>}
              </TableBody>
            </Table>
          </TableContainer>
        </Paper>
      )}

      {!isDashboard && !isFleetView && !isDriverView && !isBookingView && !isDispatchView && (
        <Paper sx={{ p: 4 }}>
          <Typography variant="h6" fontWeight={700}>{title}</Typography>
          <Typography color="text.secondary" sx={{ mt: 1 }}>
            This module is outside Phase 4.2. Its screens will be connected when the corresponding backend capabilities are implemented.
          </Typography>
        </Paper>
      )}

      <BookingDetailsDialog item={selectedBooking} open={Boolean(selectedBooking)}
        onClose={() => setSelectedBooking(null)} onChanged={loadData} />
      <VehicleCreateDialog open={vehicleDialogOpen} onClose={() => setVehicleDialogOpen(false)}
        categories={categories} onCreated={loadData} />
      <DriverCreateDialog open={driverDialogOpen} onClose={() => setDriverDialogOpen(false)}
        onCreated={loadData} />
    </Box>
  );
}
