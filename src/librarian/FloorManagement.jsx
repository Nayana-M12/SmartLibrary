import React, { useCallback, useEffect, useState } from 'react';
import { Layers, MapPin, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { Card, CardContent, CardHeader } from '../components/ui/Card';
import { Button } from '../components/ui/Button';
import { DataTable } from '../components/ui/Table';
import { EmptyState } from '../components/ui/EmptyState';
import { ConfirmDialog, Modal } from '../components/ui/Modal';
import { FormField, Input } from '../components/ui/FormField';
import { FloorMap } from '../components/floor-map/FloorMap';
import {
  FLOOR_LIST,
  SHELF_LEVELS,
} from '../components/floor-map/floorLayouts';
import {
  normalizeShelfId,
  resolveRackOnFloor,
} from '../components/floor-map/navigationGraph';
import { useToast } from '../components/ui/useToast';
import { apiRequest } from '../utils/api';

const EMPTY_LOCATION = {
  location_id: '',
  floor_number: '0',
  rack_number: '',
  shelf_number: '',
};

export function FloorManagement() {
  const { showToast } = useToast();
  const [locations, setLocations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [mapFloor, setMapFloor] = useState('ground');
  const [selectedRack, setSelectedRack] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [formMode, setFormMode] = useState('add');
  const [form, setForm] = useState(EMPTY_LOCATION);
  const [selectedLocation, setSelectedLocation] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const loadLocations = useCallback(async () => {
    setLoadError('');
    try {
      setLocations(await apiRequest('/library-locations/'));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadLocations();
  }, [loadLocations]);

  const openAddModal = () => {
    setSelectedLocation(null);
    setForm(EMPTY_LOCATION);
    setErrors({});
    setFormMode('add');
    setModalOpen(true);
  };

  const openEditModal = (location) => {
    setSelectedLocation(location);
    setForm({
      location_id: location.location_id,
      floor_number: String(location.floor_number),
      rack_number: location.rack_number,
      shelf_number: location.shelf_number,
    });
    setErrors({});
    setFormMode('edit');
    setModalOpen(true);
  };

  const handleSave = async (event) => {
    event.preventDefault();
    const nextErrors = {};
    if (formMode === 'add' && !form.location_id.trim()) {
      nextErrors.location_id = 'Location ID is required.';
    }
    if (!form.rack_number.trim()) nextErrors.rack_number = 'Rack is required.';
    else if (!resolveRackOnFloor('ground', form.rack_number.trim())) {
      nextErrors.rack_number = 'Choose a configured Ground Floor rack, R-01 through R-08.';
    }
    if (!form.shelf_number.trim()) {
      nextErrors.shelf_number = 'Shelf is required.';
    } else if (
      !SHELF_LEVELS.some(
        (shelf) => shelf.id === normalizeShelfId(form.shelf_number.trim()),
      )
    ) {
      nextErrors.shelf_number = 'Choose a configured shelf, S-01 through S-04.';
    }
    if (Number(form.floor_number) !== 0) {
      nextErrors.floor_number = 'Only the confirmed Ground Floor is configured.';
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSaving(true);
    try {
      const locationId =
        formMode === 'add' ? form.location_id.trim() : selectedLocation.location_id;
      const payload = {
        floor_number: Number(form.floor_number),
        rack_number: form.rack_number.trim(),
        shelf_number: form.shelf_number.trim(),
        ...(formMode === 'add' ? { location_id: locationId } : {}),
      };
      await apiRequest(
        formMode === 'add'
          ? '/library-locations/'
          : `/library-locations/${encodeURIComponent(locationId)}`,
        {
          method: formMode === 'add' ? 'POST' : 'PUT',
          body: JSON.stringify(payload),
        },
      );
      setModalOpen(false);
      showToast({
        title: formMode === 'add' ? 'Location added' : 'Location updated',
        description: `${locationId} is saved to the library API.`,
        tone: 'success',
      });
      await loadLocations();
    } catch (error) {
      showToast({
        title: 'Could not save location',
        description: error.message,
        tone: 'warning',
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedLocation) return;
    try {
      await apiRequest(
        `/library-locations/${encodeURIComponent(selectedLocation.location_id)}`,
        { method: 'DELETE' },
      );
      setDeleteOpen(false);
      showToast({
        title: 'Location deleted',
        description: `${selectedLocation.location_id} was removed.`,
        tone: 'success',
      });
      setSelectedLocation(null);
      await loadLocations();
    } catch (error) {
      setDeleteOpen(false);
      showToast({
        title: 'Could not delete location',
        description: error.message,
        tone: 'warning',
      });
    }
  };

  const columns = [
    { key: 'location_id', label: 'Location ID' },
    { key: 'floor_number', label: 'Floor' },
    { key: 'rack_number', label: 'Rack' },
    { key: 'shelf_number', label: 'Shelf' },
    {
      key: 'actions',
      label: 'Actions',
      align: 'right',
      render: (location) => (
        <div className="flex justify-end gap-1">
          <Button
            variant="ghost"
            size="sm"
            icon={Pencil}
            aria-label={`Edit ${location.location_id}`}
            onClick={() => openEditModal(location)}
          />
          <Button
            variant="ghost"
            size="sm"
            icon={Trash2}
            aria-label={`Delete ${location.location_id}`}
            onClick={() => {
              setSelectedLocation(location);
              setDeleteOpen(true);
            }}
          />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Library Shelf Locations"
          subtitle="Manage the floor, rack, and shelf records used by catalog books and physical copies"
          icon={Layers}
          action={
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                icon={RefreshCw}
                disabled={loading}
                onClick={loadLocations}
              >
                Refresh
              </Button>
              <Button
                variant="cyan"
                size="sm"
                icon={Plus}
                onClick={openAddModal}
              >
                Add Location
              </Button>
            </div>
          }
        />
        {loadError && (
          <div className="mx-5 mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-400/25 bg-amber-500/10 p-3 text-xs text-amber-100">
            <span>{loadError}</span>
            <Button variant="outline" size="sm" onClick={loadLocations}>
              Retry
            </Button>
          </div>
        )}
        <CardContent className="p-0">
          <DataTable
            columns={columns}
            data={locations}
            emptyState={
              <EmptyState
                icon={MapPin}
                title={
                  loading
                    ? 'Loading locations…'
                    : loadError
                      ? 'Locations unavailable'
                      : 'No library locations configured'
                }
                description={
                  loadError ||
                  (loading
                    ? 'Retrieving shelf locations from the library API.'
                    : 'Add a location before creating catalog book records.')
                }
                action={
                  !loading && !loadError ? (
                    <Button variant="cyan" icon={Plus} onClick={openAddModal}>
                      Add Location
                    </Button>
                  ) : null
                }
              />
            }
          />
        </CardContent>
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={formMode === 'add' ? 'Add Library Location' : 'Edit Library Location'}
        subtitle="Catalog books use this record for shelf navigation."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="location-form"
              variant="cyan"
              disabled={saving}
            >
              {saving ? 'Saving…' : 'Save Location'}
            </Button>
          </>
        }
      >
        <form id="location-form" onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              label="Location ID"
              htmlFor="location-id"
              error={errors.location_id}
              required={formMode === 'add'}
            >
              <Input
                id="location-id"
                value={form.location_id}
                disabled={formMode === 'edit'}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    location_id: event.target.value,
                  }))
                }
                placeholder="e.g. G-R-01-S-01"
                error={errors.location_id}
              />
            </FormField>
            <FormField
              label="Floor Number"
              htmlFor="location-floor"
              error={errors.floor_number}
              required
            >
              <Input
                id="location-floor"
                type="number"
                min="0"
                max="0"
                value={form.floor_number}
                error={errors.floor_number}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    floor_number: event.target.value,
                  }))
                }
              />
            </FormField>
            <FormField
              label="Rack Number"
              htmlFor="location-rack"
              error={errors.rack_number}
              required
            >
              <Input
                id="location-rack"
                value={form.rack_number}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    rack_number: event.target.value,
                  }))
                }
                placeholder="R-01"
                error={errors.rack_number}
              />
            </FormField>
            <FormField
              label="Shelf Number"
              htmlFor="location-shelf"
              error={errors.shelf_number}
              required
            >
              <Input
                id="location-shelf"
                value={form.shelf_number}
                onChange={(event) =>
                  setForm((prev) => ({
                    ...prev,
                    shelf_number: event.target.value,
                  }))
                }
                placeholder="S-01"
                error={errors.shelf_number}
              />
            </FormField>
          </div>
        </form>
      </Modal>

      <Card>
        <CardHeader
          title="Floor Map Inspector"
          subtitle="Static indoor map preview; location records above are sourced from the API"
          icon={MapPin}
          action={
            <div className="flex flex-wrap gap-1.5">
              {FLOOR_LIST.map((floor) => (
                <button
                  key={floor.id}
                  type="button"
                  onClick={() => {
                    setMapFloor(floor.id);
                    setSelectedRack('');
                  }}
                  className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition-colors ${
                    mapFloor === floor.id
                      ? 'bg-cyan-500 text-slate-950'
                      : 'border border-white/10 bg-slate-900/70 text-slate-300 hover:border-cyan-400/35 hover:text-white'
                  }`}
                >
                  {floor.shortName}
                </button>
              ))}
            </div>
          }
        />
        <CardContent>
          <FloorMap
            floorId={mapFloor}
            selectedRackId={selectedRack}
            interactiveRacks
            onSelectRack={setSelectedRack}
          />
        </CardContent>
      </Card>

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        onConfirm={handleDelete}
        title="Delete Library Location"
        description={`Delete ${selectedLocation?.location_id || 'this location'}? The API will prevent deletion when catalog books still reference it.`}
        confirmLabel="Delete Location"
      />
    </div>
  );
}
