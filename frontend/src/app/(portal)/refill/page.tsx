"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./refill.module.css";
import { getProducts, ProductResponse } from "@/lib/products-api";
import {
    beginSlotService,
    getInventoryBottles,
    getInventoryMovements,
    installInventoryBottle,
    InventoryBottle,
    InventoryMovement,
    refillInventoryBottle,
    removeInventoryBottle,
    replaceInventoryBottle,
} from "@/lib/inventory-api";
import {
    getMachineSlots,
    getMachines,
    MachineResponse,
    MachineSlotResponse,
} from "@/lib/machines-api";

const MACHINE_LOOKUP_ROLES = [
    "PLATFORM_SUPER_ADMIN",
    "PSA",
    "BRAND_ADMIN",
    "BA",
    "OPERATIONS_MANAGER",
    "OM",
];

function readRole(): string {
    try {
        const raw =
            sessionStorage.getItem("scentstation-user") ||
            localStorage.getItem("scentstation-user");
        if (!raw) return "";
        const user = JSON.parse(raw) as { roleCode?: string; role?: string; roles?: string[] };
        return (user.roleCode || user.role || user.roles?.[0] || "").toUpperCase();
    } catch {
        return "";
    }
}

function displayTime(value: string) {
    return new Date(value).toLocaleString();
}

export default function RefillPage() {
    const [role, setRole] = useState("");
    const [machines, setMachines] = useState<MachineResponse[]>([]);
    const [slots, setSlots] = useState<MachineSlotResponse[]>([]);
    const [bottles, setBottles] = useState<InventoryBottle[]>([]);
    const [movements, setMovements] = useState<InventoryMovement[]>([]);
    const [products, setProducts] = useState<ProductResponse[]>([]);
    const [selectedMachineId, setSelectedMachineId] = useState("");
    const [selectedSlotId, setSelectedSlotId] = useState("");
    const [manualSlotId, setManualSlotId] = useState("");
    const [selectedBottleId, setSelectedBottleId] = useState("");
    const [preparedSlotId, setPreparedSlotId] = useState<number | null>(null);
    const [slotsLoading, setSlotsLoading] = useState(false);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");

    const canLookupSlots = MACHINE_LOOKUP_ROLES.includes(role);
    const selectedMachine = machines.find((machine) => String(machine.id) === selectedMachineId);
    const selectedSlot = slots.find((slot) => String(slot.id) === selectedSlotId);
    const slotId = canLookupSlots ? Number(selectedSlotId) : Number(manualSlotId);
    const currentBottle = bottles.find((bottle) => bottle.slotId === slotId);
    const availableBottles = useMemo(
        () =>
            bottles.filter(
                (bottle) =>
                    bottle.status === "AVAILABLE" &&
                    bottle.slotId === null &&
                    (!selectedSlot?.productId || bottle.productId === selectedSlot.productId),
            ),
        [bottles, selectedSlot],
    );
    const productNames = useMemo(
        () => new Map(products.map((product) => [product.id, product.name])),
        [products],
    );
    const selectedBottle = bottles.find((bottle) => String(bottle.id) === selectedBottleId);

    const loadData = useCallback(async (activeRole: string) => {
        setLoading(true);
        setError("");
        try {
            const requests = [
                getInventoryBottles(),
                getInventoryMovements(),
                getProducts(),
            ] as const;
            const [nextBottles, nextMovements, nextProducts] = await Promise.all(requests);
            setBottles(nextBottles);
            setMovements(nextMovements);
            setProducts(nextProducts);
            if (MACHINE_LOOKUP_ROLES.includes(activeRole)) {
                setMachines(await getMachines());
            } else {
                setMachines([]);
            }
        } catch (loadError) {
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Unable to load inventory and refill data from the API.",
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const activeRole = readRole();
        setRole(activeRole);
        void loadData(activeRole);
    }, [loadData]);

    useEffect(() => {
        if (!selectedMachineId || !canLookupSlots) {
            setSlots([]);
            setSelectedSlotId("");
            return;
        }
        let cancelled = false;
        setSlotsLoading(true);
        setError("");
        getMachineSlots(Number(selectedMachineId))
            .then((result) => {
                if (!cancelled) setSlots(result);
            })
            .catch((loadError: unknown) => {
                if (!cancelled) {
                    setSlots([]);
                    setError(
                        loadError instanceof Error
                            ? loadError.message
                            : "Unable to load slots for this machine.",
                    );
                }
            })
            .finally(() => {
                if (!cancelled) setSlotsLoading(false);
            });
        return () => {
            cancelled = true;
        };
    }, [selectedMachineId, canLookupSlots]);

    const reloadAfterMutation = async (message: string) => {
        setNotice(message);
        await loadData(role);
    };

    const runMutation = async (
        action: () => Promise<unknown>,
        message: string,
        preserveServiceMode = false,
    ) => {
        setSaving(true);
        setError("");
        setNotice("");
        try {
            await action();
            if (!preserveServiceMode) setPreparedSlotId(null);
            await reloadAfterMutation(message);
        } catch (actionError) {
            setError(actionError instanceof Error ? actionError.message : "The inventory operation failed.");
        } finally {
            setSaving(false);
        }
    };

    const startService = () => {
        if (!Number.isSafeInteger(slotId) || slotId <= 0) {
            setError("Select or enter a valid slot ID first.");
            return;
        }
        void runMutation(
            async () => {
                await beginSlotService(slotId);
                setPreparedSlotId(slotId);
            },
            `Slot ${slotId} is in service mode for this session.`,
            true,
        );
    };

    const submitRefill = (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        if (preparedSlotId !== slotId) {
            setError("Begin service for this slot before refilling it.");
            return;
        }
        const data = new FormData(event.currentTarget);
        void runMutation(
            () =>
                refillInventoryBottle(slotId, {
                    quantityMl: Number(data.get("quantityMl")),
                    reason: String(data.get("reason")).trim(),
                }),
            `Bottle in slot ${slotId} refilled.`,
        );
    };

    const submitInstallation = (event: FormEvent<HTMLFormElement>, replace: boolean) => {
        event.preventDefault();
        if (preparedSlotId !== slotId) {
            setError("Begin service for this slot before installing or replacing a bottle.");
            return;
        }
        const bottleId = Number(new FormData(event.currentTarget).get("bottleId"));
        const incomingBottle = bottles.find((bottle) => bottle.id === bottleId);
        if (!incomingBottle || !availableBottles.some((bottle) => bottle.id === incomingBottle.id)) {
            setError("Select an available bottle from inventory.");
            return;
        }
        const data = new FormData(event.currentTarget);
        const request = {
            bottleId: incomingBottle.id,
            initialQuantityMl: Number(data.get("initialQuantityMl")),
        };
        void runMutation(
            () =>
                replace
                    ? replaceInventoryBottle(slotId, request)
                    : installInventoryBottle(slotId, request),
            `${replace ? "Bottle replaced" : "Bottle installed"} in slot ${slotId}.`,
        );
    };

    const serviceable = Number.isSafeInteger(slotId) && slotId > 0;
    const installedBottleMovements = currentBottle
        ? movements.filter((movement) => movement.bottleId === currentBottle.id)
        : [];

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Bottle service</h1>
                        <p className={styles.scopeBadge}>
                            Physical inventory operations connected to the backend API
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        <button
                            className={styles.secondaryGoldBtn}
                            onClick={() => void loadData(role)}
                            disabled={loading || saving}
                        >
                            Refresh
                        </button>
                    </div>
                </header>

                <p>
                    The API supports service mode, bottle installation/replacement, refill, removal,
                    and movement history. It does not provide scheduled refill tasks, staff assignment,
                    or test-spray operations.
                </p>
                {error && <p role="alert">{error}</p>}
                {notice && <p role="status">{notice}</p>}
                {!canLookupSlots && (role === "IS" || role === "INVENTORY_STAFF") && (
                    <p role="note">
                        Inventory staff can use inventory operations, but the machine and slot lookup
                        endpoints do not grant this role access. Enter a slot ID from an authorized
                        machine/slot view; bottle-to-slot product matching is still enforced by the API.
                    </p>
                )}
                {!role && <p role="alert">Your role could not be read. The API will enforce access.</p>}

                <div className={styles.glassCard}>
                    <h2>Select a slot</h2>
                    {canLookupSlots ? (
                        <>
                            <label>
                                Machine
                                <select
                                    className={styles.selectInput}
                                    value={selectedMachineId}
                                    onChange={(event) => {
                                        setSelectedMachineId(event.target.value);
                                        setSelectedSlotId("");
                                        setPreparedSlotId(null);
                                    }}
                                >
                                    <option value="">Select a machine</option>
                                    {machines.map((machine) => (
                                        <option key={machine.id} value={machine.id}>
                                            {machine.deviceIdentity} · {machine.locationName || "No location"}
                                        </option>
                                    ))}
                                </select>
                            </label>{" "}
                            <label>
                                Slot
                                <select
                                    className={styles.selectInput}
                                    value={selectedSlotId}
                                    onChange={(event) => {
                                        setSelectedSlotId(event.target.value);
                                        setPreparedSlotId(null);
                                    }}
                                    disabled={!selectedMachineId || slotsLoading}
                                >
                                    <option value="">{slotsLoading ? "Loading slots…" : "Select a slot"}</option>
                                    {slots.map((slot) => (
                                        <option key={slot.id} value={slot.id}>
                                            Slot {slot.slotNumber} · ID {slot.id} · {slot.productName || "No product"}
                                        </option>
                                    ))}
                                </select>
                            </label>{" "}
                            {selectedMachine && <span>Machine ID: {selectedMachine.id}</span>}
                        </>
                    ) : (
                        <label>
                            Slot ID
                            <input
                                className={styles.selectInput}
                                type="number"
                                min="1"
                                value={manualSlotId}
                                onChange={(event) => {
                                    setManualSlotId(event.target.value);
                                    setPreparedSlotId(null);
                                }}
                            />
                        </label>
                    )}
                    {selectedSlot && (
                        <p>
                            Product: {selectedSlot.productName || "Not assigned"} · Slot status: {selectedSlot.status}
                        </p>
                    )}
                    <p>
                        {preparedSlotId === slotId && serviceable
                            ? `Slot ${slotId} was prepared for service in this page session.`
                            : "Service mode is not reported by the inventory API; prepare the selected slot before each physical operation."}
                    </p>
                    <button
                        className={styles.primaryGoldBtn}
                        onClick={startService}
                        disabled={!serviceable || saving || loading}
                    >
                        Begin service
                    </button>
                </div>

                <div className={styles.glassCard}>
                    <h2>Selected bottle</h2>
                    {loading ? (
                        <p>Loading bottles…</p>
                    ) : currentBottle ? (
                        <p>
                            {currentBottle.bottleCode} · {productNames.get(currentBottle.productId) || `Product ${currentBottle.productId}`}
                            {" · "}{currentBottle.status}
                            {" · "}{currentBottle.remainingQuantityMl}/{currentBottle.initialQuantityMl} ml
                        </p>
                    ) : (
                        <p>No bottle is currently linked to this slot in the inventory response.</p>
                    )}
                    {currentBottle && (
                        <>
                            <form onSubmit={submitRefill}>
                                <label>Refill amount (ml) <input name="quantityMl" type="number" min="1" required /></label>{" "}
                                <label>Reason <input name="reason" maxLength={300} /></label>{" "}
                                <button
                                    className={styles.primaryGoldBtn}
                                    disabled={saving || !serviceable || preparedSlotId !== slotId}
                                >
                                    Refill bottle
                                </button>
                            </form>
                            <button
                                className={styles.actionButton}
                                disabled={saving || !serviceable || preparedSlotId !== slotId}
                                onClick={() =>
                                    void runMutation(
                                        () => removeInventoryBottle(slotId),
                                        `Bottle removed from slot ${slotId}.`,
                                    )
                                }
                            >
                                Remove bottle
                            </button>{" "}
                            <form onSubmit={(event) => submitInstallation(event, true)}>
                                <label>
                                    Replacement bottle
                                    <select
                                        className={styles.selectInput}
                                        name="bottleId"
                                        value={selectedBottleId}
                                        onChange={(event) => setSelectedBottleId(event.target.value)}
                                        required
                                    >
                                        <option value="">Select available stock</option>
                                        {availableBottles.map((bottle) => (
                                            <option key={bottle.id} value={bottle.id}>
                                                {bottle.bottleCode} · {productNames.get(bottle.productId) || `Product ${bottle.productId}`} · {bottle.remainingQuantityMl} ml
                                            </option>
                                        ))}
                                    </select>
                                </label>{" "}
                                <label>
                                    Initial quantity (ml)
                                    <input
                                        key={`replace-${selectedBottle?.id ?? "none"}`}
                                        name="initialQuantityMl"
                                        type="number"
                                        min="1"
                                        max={selectedBottle?.remainingQuantityMl}
                                        defaultValue={selectedBottle?.remainingQuantityMl || ""}
                                        required
                                    />
                                </label>{" "}
                                <button
                                    className={styles.primaryGoldBtn}
                                    disabled={saving || !serviceable || preparedSlotId !== slotId || availableBottles.length === 0}
                                >
                                    Replace bottle
                                </button>
                            </form>
                        </>
                    )}
                </div>

                {!currentBottle && (
                    <div className={styles.glassCard}>
                        <h2>Install an available bottle</h2>
                        <form onSubmit={(event) => submitInstallation(event, false)}>
                            <label>
                                Available bottle
                                <select
                                    className={styles.selectInput}
                                    name="bottleId"
                                    value={selectedBottleId}
                                    onChange={(event) => setSelectedBottleId(event.target.value)}
                                    required
                                >
                                    <option value="">Select stock</option>
                                    {availableBottles.map((bottle) => (
                                        <option key={bottle.id} value={bottle.id}>
                                            {bottle.bottleCode} · {productNames.get(bottle.productId) || `Product ${bottle.productId}`} · {bottle.remainingQuantityMl} ml
                                        </option>
                                    ))}
                                </select>
                            </label>{" "}
                            <label>
                                Initial quantity (ml)
                                <input
                                    key={`install-${selectedBottle?.id ?? "none"}`}
                                    name="initialQuantityMl"
                                    type="number"
                                    min="1"
                                    max={selectedBottle?.remainingQuantityMl}
                                    defaultValue={selectedBottle?.remainingQuantityMl || ""}
                                    required
                                />
                            </label>{" "}
                            <button
                                className={styles.primaryGoldBtn}
                                disabled={saving || !serviceable || preparedSlotId !== slotId || availableBottles.length === 0}
                            >
                                Install bottle
                            </button>
                        </form>
                    </div>
                )}
            </section>

            <section className={styles.tableCard}>
                <h2>Movement history {currentBottle ? `for ${currentBottle.bottleCode}` : ""}</h2>
                {loading ? (
                    <p>Loading movement history…</p>
                ) : installedBottleMovements.length === 0 ? (
                    <p>No movement history for the selected bottle.</p>
                ) : (
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr><th>When</th><th>Movement</th><th>Quantity</th><th>Before → after</th><th>Reason</th></tr>
                            </thead>
                            <tbody>
                                {installedBottleMovements.map((movement) => (
                                    <tr className={styles.tableRow} key={movement.id}>
                                        <td className={styles.tableCell}>{displayTime(movement.performedAt)}</td>
                                        <td className={styles.tableCell}>{movement.movementType}</td>
                                        <td className={styles.tableCell}>{movement.quantityMl} ml</td>
                                        <td className={styles.tableCell}>{movement.quantityBeforeMl} → {movement.quantityAfterMl} ml</td>
                                        <td className={styles.tableCell}>{movement.reason}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}
