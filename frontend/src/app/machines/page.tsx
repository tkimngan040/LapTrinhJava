"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  AlertCircle,
  Cpu,
  Loader2,
  MapPin,
  Plus,
  RefreshCw,
  Sliders,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import { ApiClientError } from "@/lib/api";
import {
  createMachine,
  getMachineDetail,
  listLocations,
  listMachines,
  updateMachineSlot,
  updateMachineStatus,
  type ConnectivityStatus,
  type CreateMachineRequest,
  type LocationItem,
  type Machine,
  type MachineDetail,
  type MachineSlot,
  type OperatingStatus,
  type SlotStatus,
} from "@/lib/machines-api";
import { listProducts, type Product } from "@/lib/products-api";

const OPERATING_STATUSES: readonly OperatingStatus[] = [
  "ACTIVE",
  "MAINTENANCE",
  "DISABLED",
  "ERROR",
];

const SLOT_STATUSES: readonly SlotStatus[] = [
  "AVAILABLE",
  "EMPTY",
  "LOW",
  "DISABLED",
];

interface MachineFormState {
  serialNumber: string;
  deviceId: string;
  locationId: string;
  firmwareVersion: string;
  slotCount: string;
}

interface SlotDraft {
  productId: string;
  price: string;
  sprayDurationMs: string;
  lowStockThreshold: string;
  status: SlotStatus;
}

const INITIAL_MACHINE_FORM: MachineFormState = {
  serialNumber: "",
  deviceId: "",
  locationId: "",
  firmwareVersion: "1.0.0",
  slotCount: "4",
};

function formatError(err: unknown): string {
  if (err instanceof ApiClientError) {
    return err.status > 0
      ? `[${err.status} ${err.code}] ${err.message}`
      : `[${err.code}] ${err.message}`;
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Unexpected error while contacting backend.";
}

function connectivityBadgeClass(status: ConnectivityStatus): string {
  switch (status) {
    case "ONLINE":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "UNSTABLE":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "OFFLINE":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
}

function operatingBadgeClass(status: OperatingStatus): string {
  switch (status) {
    case "ACTIVE":
      return "border-sky-500/30 bg-sky-500/10 text-sky-300";
    case "MAINTENANCE":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "DISABLED":
      return "border-slate-600 bg-slate-800 text-slate-300";
    case "ERROR":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
}

function slotBadgeClass(status: SlotStatus): string {
  switch (status) {
    case "AVAILABLE":
      return "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";
    case "LOW":
      return "border-amber-500/30 bg-amber-500/10 text-amber-300";
    case "EMPTY":
      return "border-slate-600 bg-slate-800 text-slate-300";
    case "DISABLED":
      return "border-rose-500/30 bg-rose-500/10 text-rose-300";
  }
}

export default function MachinesPage() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [locations, setLocations] = useState<LocationItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedMachineId, setSelectedMachineId] = useState<number | null>(null);
  const [selectedDetail, setSelectedDetail] = useState<MachineDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);

  const [showCreateForm, setShowCreateForm] = useState<boolean>(false);
  const [machineForm, setMachineForm] =
    useState<MachineFormState>(INITIAL_MACHINE_FORM);
  const [creating, setCreating] = useState<boolean>(false);

  const [editingSlotId, setEditingSlotId] = useState<number | null>(null);
  const [slotDraft, setSlotDraft] = useState<SlotDraft | null>(null);
  const [savingSlotId, setSavingSlotId] = useState<number | null>(null);
  const [updatingMachineId, setUpdatingMachineId] = useState<number | null>(null);

  const loadOverview = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const [machineList, locationList, productList] = await Promise.all([
        listMachines(undefined, signal),
        listLocations(undefined, signal).catch(() => [] as LocationItem[]),
        listProducts({}, signal).catch(() => [] as Product[]),
      ]);
      if (!signal?.aborted) {
        setMachines(machineList);
        setLocations(locationList);
        setProducts(productList);
      }
    } catch (err) {
      if (!signal?.aborted) {
        setError(formatError(err));
      }
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }, []);

  const loadMachineDetail = useCallback(
    async (machineId: number, signal?: AbortSignal) => {
      setDetailLoading(true);
      setActionError(null);
      try {
        const detail = await getMachineDetail(machineId, signal);
        if (!signal?.aborted) {
          setSelectedDetail(detail);
        }
      } catch (err) {
        if (!signal?.aborted) {
          setActionError(formatError(err));
        }
      } finally {
        if (!signal?.aborted) {
          setDetailLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    const controller = new AbortController();
    void loadOverview(controller.signal);
    return () => controller.abort();
  }, [loadOverview]);

  useEffect(() => {
    if (selectedMachineId === null) {
      setSelectedDetail(null);
      return;
    }
    const controller = new AbortController();
    void loadMachineDetail(selectedMachineId, controller.signal);
    return () => controller.abort();
  }, [selectedMachineId, loadMachineDetail]);

  const handleCreateMachine = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setActionError(null);
    setCreating(true);
    try {
      const parsedSlots = Number(machineForm.slotCount);
      const payload: CreateMachineRequest = {
        serialNumber: machineForm.serialNumber.trim(),
        deviceId: machineForm.deviceId.trim(),
        locationId: machineForm.locationId
          ? Number(machineForm.locationId)
          : undefined,
        firmwareVersion: machineForm.firmwareVersion.trim() || undefined,
        slotCount: Number.isInteger(parsedSlots) && parsedSlots > 0 ? parsedSlots : 4,
      };
      const created = await createMachine(payload);
      setMachines((prev) => [...prev, created]);
      setMachineForm(INITIAL_MACHINE_FORM);
      setShowCreateForm(false);
      setSelectedMachineId(created.machineId);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setCreating(false);
    }
  };

  const handleOperatingStatusChange = async (
    machineId: number,
    status: OperatingStatus
  ) => {
    setActionError(null);
    setUpdatingMachineId(machineId);
    try {
      const updated = await updateMachineStatus(machineId, status);
      setMachines((prev) =>
        prev.map((m) => (m.machineId === machineId ? updated : m))
      );
      if (selectedDetail && selectedDetail.machineId === machineId) {
        setSelectedDetail({
          ...selectedDetail,
          operatingStatus: updated.operatingStatus,
        });
      }
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setUpdatingMachineId(null);
    }
  };

  const beginEditSlot = (slot: MachineSlot) => {
    setEditingSlotId(slot.slotId);
    setSlotDraft({
      productId: slot.productId !== null && slot.productId !== undefined ? String(slot.productId) : "",
      price: slot.price !== null && slot.price !== undefined ? String(slot.price) : "",
      sprayDurationMs: String(slot.sprayDurationMs),
      lowStockThreshold: String(slot.lowStockThreshold),
      status: slot.status,
    });
  };

  const handleSaveSlot = async (machineId: number, slotId: number) => {
    if (!slotDraft) {
      return;
    }
    setActionError(null);
    setSavingSlotId(slotId);
    try {
      const priceValue =
        slotDraft.price.trim().length > 0 ? Number(slotDraft.price) : undefined;
      const sprayDurationValue = Number(slotDraft.sprayDurationMs);
      const thresholdValue = Number(slotDraft.lowStockThreshold);

      const updated = await updateMachineSlot(machineId, slotId, {
        productId: slotDraft.productId ? Number(slotDraft.productId) : undefined,
        price: priceValue,
        sprayDurationMs: Number.isFinite(sprayDurationValue)
          ? sprayDurationValue
          : undefined,
        lowStockThreshold: Number.isFinite(thresholdValue)
          ? thresholdValue
          : undefined,
        status: slotDraft.status,
      });

      setSelectedDetail((prev) => {
        if (!prev) {
          return prev;
        }
        return {
          ...prev,
          slots: prev.slots.map((s) => (s.slotId === slotId ? updated : s)),
        };
      });
      setEditingSlotId(null);
      setSlotDraft(null);
    } catch (err) {
      setActionError(formatError(err));
    } finally {
      setSavingSlotId(null);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-6 py-10">
      <header className="flex flex-col justify-between gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            S07 · Fleet & Slot Configuration
          </p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight text-slate-50">
            Machines & Slots
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Monitor kiosk connectivity (ONLINE / OFFLINE), manage operating
            status, and configure individual fragrance slots.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadOverview()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-700 bg-slate-900 px-3.5 py-2 text-sm font-medium text-slate-200 transition hover:border-slate-500 hover:bg-slate-800 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setShowCreateForm((prev) => !prev);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 transition hover:bg-amber-300"
          >
            {showCreateForm ? (
              <>
                <X className="h-4 w-4" />
                Close
              </>
            ) : (
              <>
                <Plus className="h-4 w-4" />
                Register Machine
              </>
            )}
          </button>
        </div>
      </header>

      {actionError && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-4 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <p>{actionError}</p>
        </div>
      )}

      {showCreateForm && (
        <section className="rounded-xl border border-slate-800 bg-slate-900/80 p-6">
          <h2 className="mb-4 text-base font-semibold text-slate-100">
            Register New Kiosk Machine
          </h2>
          <form
            onSubmit={handleCreateMachine}
            className="grid gap-4 md:grid-cols-2"
          >
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Serial Number *</span>
              <input
                type="text"
                required
                maxLength={60}
                value={machineForm.serialNumber}
                onChange={(e) =>
                  setMachineForm({ ...machineForm, serialNumber: e.target.value })
                }
                placeholder="SN-2026-0001"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">IoT Device ID *</span>
              <input
                type="text"
                required
                maxLength={60}
                value={machineForm.deviceId}
                onChange={(e) =>
                  setMachineForm({ ...machineForm, deviceId: e.target.value })
                }
                placeholder="kiosk-hcm-01"
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </label>

            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-slate-300">Location</span>
              <select
                value={machineForm.locationId}
                onChange={(e) =>
                  setMachineForm({ ...machineForm, locationId: e.target.value })
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              >
                <option value="">In storage (unassigned)</option>
                {locations.map((loc) => (
                  <option key={loc.locationId} value={loc.locationId}>
                    {loc.name}
                  </option>
                ))}
              </select>
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-slate-300">Firmware</span>
                <input
                  type="text"
                  maxLength={40}
                  value={machineForm.firmwareVersion}
                  onChange={(e) =>
                    setMachineForm({
                      ...machineForm,
                      firmwareVersion: e.target.value,
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm">
                <span className="text-slate-300">Initial Slots</span>
                <input
                  type="number"
                  min={1}
                  max={32}
                  value={machineForm.slotCount}
                  onChange={(e) =>
                    setMachineForm({ ...machineForm, slotCount: e.target.value })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 md:col-span-2">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-700 px-4 py-2 text-sm font-medium text-slate-300 hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={creating}
                className="inline-flex items-center gap-2 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
              >
                {creating && <Loader2 className="h-4 w-4 animate-spin" />}
                Register
              </button>
            </div>
          </form>
        </section>
      )}

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-xl border border-slate-800 bg-slate-900/50 py-16 text-sm text-slate-400">
          <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
          Loading machines...
        </div>
      ) : error ? (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-xl border border-rose-500/40 bg-rose-950/30 p-5 text-sm text-rose-200"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-400" />
          <div>
            <p className="font-semibold text-rose-100">Failed to load machines</p>
            <p className="mt-1 font-mono text-xs text-rose-200/90">{error}</p>
          </div>
        </div>
      ) : machines.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-slate-800 bg-slate-900/40 py-16 text-center">
          <Cpu className="h-8 w-8 text-slate-600" />
          <p className="text-sm font-medium text-slate-300">No machines registered</p>
          <p className="text-xs text-slate-500">
            Register a kiosk machine to start configuring slots and receiving
            IoT heartbeats.
          </p>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          <section className="space-y-3 lg:col-span-5">
            {machines.map((machine) => {
              const isSelected = selectedMachineId === machine.machineId;
              const isOnline = machine.connectivityStatus === "ONLINE";

              return (
                <div
                  key={machine.machineId}
                  onClick={() => setSelectedMachineId(machine.machineId)}
                  className={`cursor-pointer rounded-xl border p-4 transition ${
                    isSelected
                      ? "border-amber-400/70 bg-slate-900"
                      : "border-slate-800 bg-slate-900/60 hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm font-semibold text-slate-100">
                        {machine.deviceId}
                      </p>
                      <p className="text-xs text-slate-400">
                        SN: {machine.serialNumber}
                      </p>
                    </div>
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${connectivityBadgeClass(
                        machine.connectivityStatus
                      )}`}
                    >
                      {isOnline ? (
                        <Wifi className="h-3 w-3" />
                      ) : (
                        <WifiOff className="h-3 w-3" />
                      )}
                      {machine.connectivityStatus}
                    </span>
                  </div>

                  <div className="mt-3 flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`inline-flex rounded-md border px-2 py-0.5 font-medium ${operatingBadgeClass(
                        machine.operatingStatus
                      )}`}
                    >
                      {machine.operatingStatus}
                    </span>
                    <span className="text-slate-500">
                      {machine.lastSeenAt
                        ? `Last seen ${new Date(machine.lastSeenAt).toLocaleString()}`
                        : "Never seen"}
                    </span>
                  </div>
                </div>
              );
            })}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/60 p-5 lg:col-span-7">
            {selectedMachineId === null ? (
              <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-center">
                <Sliders className="h-8 w-8 text-slate-600" />
                <p className="text-sm font-medium text-slate-300">
                  Select a machine to inspect its slots
                </p>
                <p className="text-xs text-slate-500">
                  Click any machine card on the left to view or update slot
                  products, prices, and statuses.
                </p>
              </div>
            ) : detailLoading || !selectedDetail ? (
              <div className="flex min-h-[260px] items-center justify-center gap-2 text-sm text-slate-400">
                <Loader2 className="h-5 w-5 animate-spin text-amber-400" />
                Loading machine details...
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col justify-between gap-3 border-b border-slate-800 pb-4 sm:flex-row sm:items-center">
                  <div>
                    <h2 className="font-mono text-lg font-bold text-slate-50">
                      {selectedDetail.deviceId}
                    </h2>
                    <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                      <span>SN: {selectedDetail.serialNumber}</span>
                      <span>
                        Firmware: {selectedDetail.firmwareVersion ?? "—"}
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3.5 w-3.5 text-slate-500" />
                        {selectedDetail.location?.name ?? "Unassigned"}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <label className="text-xs text-slate-400">Operating:</label>
                    <select
                      disabled={updatingMachineId === selectedDetail.machineId}
                      value={selectedDetail.operatingStatus}
                      onChange={(e) =>
                        void handleOperatingStatusChange(
                          selectedDetail.machineId,
                          e.target.value as OperatingStatus
                        )
                      }
                      className="rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-amber-400 focus:outline-none"
                    >
                      {OPERATING_STATUSES.map((status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <h3 className="mb-3 text-sm font-semibold text-slate-200">
                    Slots ({selectedDetail.slots.length})
                  </h3>

                  {selectedDetail.slots.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-slate-800 p-4 text-center text-xs text-slate-500">
                      No slots configured for this machine.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {selectedDetail.slots.map((slot) => {
                        const isEditing = editingSlotId === slot.slotId && slotDraft !== null;
                        const isSaving = savingSlotId === slot.slotId;

                        return (
                          <div
                            key={slot.slotId}
                            className="rounded-lg border border-slate-800 bg-slate-950/70 p-4"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold text-amber-300">
                                  Slot #{slot.slotNumber}
                                </span>
                                <span className="text-sm font-medium text-slate-100">
                                  {slot.productName ?? "Unassigned"}
                                </span>
                              </div>
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-semibold ${slotBadgeClass(
                                  slot.status
                                )}`}
                              >
                                {slot.status}
                              </span>
                            </div>

                            {isEditing && slotDraft ? (
                              <div className="mt-3 grid gap-3 border-t border-slate-800 pt-3 sm:grid-cols-2">
                                <label className="flex flex-col gap-1 text-xs">
                                  <span className="text-slate-400">Product</span>
                                  <select
                                    value={slotDraft.productId}
                                    onChange={(e) =>
                                      setSlotDraft({
                                        ...slotDraft,
                                        productId: e.target.value,
                                      })
                                    }
                                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                                  >
                                    <option value="">Keep current / unassigned</option>
                                    {products.map((p) => (
                                      <option key={p.productId} value={p.productId}>
                                        {p.name} ({Number(p.pricePerSpray).toLocaleString()})
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label className="flex flex-col gap-1 text-xs">
                                  <span className="text-slate-400">Slot Status</span>
                                  <select
                                    value={slotDraft.status}
                                    onChange={(e) =>
                                      setSlotDraft({
                                        ...slotDraft,
                                        status: e.target.value as SlotStatus,
                                      })
                                    }
                                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                                  >
                                    {SLOT_STATUSES.map((status) => (
                                      <option key={status} value={status}>
                                        {status}
                                      </option>
                                    ))}
                                  </select>
                                </label>

                                <label className="flex flex-col gap-1 text-xs">
                                  <span className="text-slate-400">
                                    Price Override (blank = product default)
                                  </span>
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={slotDraft.price}
                                    onChange={(e) =>
                                      setSlotDraft({
                                        ...slotDraft,
                                        price: e.target.value,
                                      })
                                    }
                                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                                  />
                                </label>

                                <label className="flex flex-col gap-1 text-xs">
                                  <span className="text-slate-400">
                                    Spray Duration (ms)
                                  </span>
                                  <input
                                    type="number"
                                    min={1}
                                    value={slotDraft.sprayDurationMs}
                                    onChange={(e) =>
                                      setSlotDraft({
                                        ...slotDraft,
                                        sprayDurationMs: e.target.value,
                                      })
                                    }
                                    className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100 focus:border-amber-400 focus:outline-none"
                                  />
                                </label>

                                <div className="flex justify-end gap-2 sm:col-span-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingSlotId(null);
                                      setSlotDraft(null);
                                    }}
                                    className="rounded border border-slate-700 px-3 py-1.5 text-xs text-slate-300 hover:bg-slate-800"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={isSaving}
                                    onClick={() =>
                                      void handleSaveSlot(
                                        selectedDetail.machineId,
                                        slot.slotId
                                      )
                                    }
                                    className="inline-flex items-center gap-1.5 rounded bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 disabled:opacity-60"
                                  >
                                    {isSaving && (
                                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                    )}
                                    Save Slot
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
                                <div className="flex flex-wrap gap-4">
                                  <span>
                                    Effective Price:{" "}
                                    <strong className="font-mono text-slate-200">
                                      {slot.effectivePrice !== null &&
                                      slot.effectivePrice !== undefined
                                        ? Number(slot.effectivePrice).toLocaleString()
                                        : "—"}
                                    </strong>
                                  </span>
                                  <span>
                                    Spray:{" "}
                                    <strong className="font-mono text-slate-200">
                                      {slot.sprayDurationMs}ms
                                    </strong>
                                  </span>
                                  <span>
                                    Low Stock:{" "}
                                    <strong className="font-mono text-slate-200">
                                      {slot.lowStockThreshold}ml
                                    </strong>
                                  </span>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => beginEditSlot(slot)}
                                  className="rounded border border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-200 transition hover:border-amber-400 hover:text-amber-300"
                                >
                                  Configure
                                </button>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
