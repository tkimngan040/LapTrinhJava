"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import styles from "./inventory.module.css";
import { getProducts, ProductResponse } from "@/lib/products-api";
import {
    adjustInventoryBottle,
    changeInventoryBottleStatus,
    getInventoryBatches,
    getInventoryBottles,
    getInventoryMovements,
    InventoryBatch,
    InventoryBottle,
    InventoryMovement,
    receiveInventoryBatch,
    registerInventoryBottle,
} from "@/lib/inventory-api";

type Tab = "bottles" | "batches" | "movements";

function currentRole(): string {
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

function dateLabel(value: string | null) {
    return value ? new Date(value).toLocaleDateString() : "—";
}

function timeLabel(value: string) {
    return new Date(value).toLocaleString();
}

export default function InventoryPage() {
    const [batches, setBatches] = useState<InventoryBatch[]>([]);
    const [bottles, setBottles] = useState<InventoryBottle[]>([]);
    const [movements, setMovements] = useState<InventoryMovement[]>([]);
    const [products, setProducts] = useState<ProductResponse[]>([]);
    const [role, setRole] = useState("");
    const [tab, setTab] = useState<Tab>("bottles");
    const [search, setSearch] = useState("");
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [notice, setNotice] = useState("");
    const [batchForm, setBatchForm] = useState(false);
    const [bottleForm, setBottleForm] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        setError("");
        try {
            const [nextBatches, nextBottles, nextMovements, nextProducts] =
                await Promise.all([
                    getInventoryBatches(),
                    getInventoryBottles(),
                    getInventoryMovements(),
                    getProducts(),
                ]);
            setBatches(nextBatches);
            setBottles(nextBottles);
            setMovements(nextMovements);
            setProducts(nextProducts);
        } catch (loadError) {
            setError(
                loadError instanceof Error
                    ? loadError.message
                    : "Unable to load inventory from the API.",
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        setRole(currentRole());
        void loadData();
    }, [loadData]);

    const productNames = useMemo(
        () => new Map(products.map((product) => [product.id, product.name])),
        [products],
    );
    const batchNumbers = useMemo(
        () => new Map(batches.map((batch) => [batch.id, batch.batchNumber])),
        [batches],
    );
    const canAdjust = ["PLATFORM_SUPER_ADMIN", "PSA", "BRAND_ADMIN", "BA", "OPERATIONS_MANAGER", "OM"].includes(role);

    const filteredBottles = bottles.filter((bottle) =>
        `${bottle.bottleCode} ${bottle.status} ${productNames.get(bottle.productId) || ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
    );
    const filteredBatches = batches.filter((batch) =>
        `${batch.batchNumber} ${productNames.get(batch.productId) || ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
    );
    const filteredMovements = movements.filter((movement) =>
        `${movement.movementType} ${movement.reason} ${movement.bottleId} ${movement.slotId ?? ""}`
            .toLowerCase()
            .includes(search.toLowerCase()),
    );

    const refreshAfterSave = async (message: string) => {
        setNotice(message);
        await loadData();
    };

    const submitBatch = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        const expiryDate = String(data.get("expiryDate") || "");
        setSaving(true);
        setError("");
        try {
            await receiveInventoryBatch({
                productId: Number(data.get("productId")),
                batchNumber: String(data.get("batchNumber")).trim(),
                quantity: Number(data.get("quantity")),
                receivedDate: String(data.get("receivedDate")),
                expiryDate: expiryDate || null,
            });
            setBatchForm(false);
            await refreshAfterSave("Batch received and saved.");
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Unable to receive batch.");
        } finally {
            setSaving(false);
        }
    };

    const submitBottle = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        setSaving(true);
        setError("");
        try {
            await registerInventoryBottle({
                batchId: Number(data.get("batchId")),
                bottleCode: String(data.get("bottleCode")).trim(),
                initialQuantityMl: Number(data.get("initialQuantityMl")),
            });
            setBottleForm(false);
            await refreshAfterSave("Bottle registered and saved.");
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "Unable to register bottle.");
        } finally {
            setSaving(false);
        }
    };

    const updateBottle = async (operation: () => Promise<unknown>, successMessage: string) => {
        setSaving(true);
        setError("");
        setNotice("");
        try {
            await operation();
            await refreshAfterSave(successMessage);
        } catch (saveError) {
            setError(saveError instanceof Error ? saveError.message : "The inventory update failed.");
        } finally {
            setSaving(false);
        }
    };

    const adjustBottle = (bottle: InventoryBottle) => {
        const quantity = window.prompt(
            `Enter remaining quantity (0–${bottle.initialQuantityMl} ml):`,
            String(bottle.remainingQuantityMl),
        );
        if (quantity === null) return;
        const reason = window.prompt("Reason for this stock adjustment:");
        if (reason === null) return;
        void updateBottle(
            () =>
                adjustInventoryBottle(bottle.id, {
                    remainingQuantityMl: Number(quantity),
                    reason,
                }),
            `Bottle ${bottle.bottleCode} adjusted.`,
        );
    };

    const changeStatus = (bottle: InventoryBottle, status: "DAMAGED" | "EXPIRED") => {
        const reason = window.prompt(`Reason for marking this bottle ${status.toLowerCase()}:`);
        if (!reason) return;
        void updateBottle(
            () => changeInventoryBottleStatus(bottle.id, { status, reason }),
            `Bottle ${bottle.bottleCode} marked ${status}.`,
        );
    };

    return (
        <main className={styles.container}>
            <section className={styles.heroBannerCard}>
                <header className={styles.header}>
                    <div>
                        <h1 className={styles.title}>Inventory</h1>
                        <p className={styles.scopeBadge}>
                            Stock, bottles, and movement history from the inventory API
                        </p>
                    </div>
                    <div className={styles.headerActions}>
                        <button
                            className={styles.secondaryGoldBtn}
                            onClick={() => void loadData()}
                            disabled={loading || saving}
                        >
                            Refresh
                        </button>
                        <button
                            className={styles.secondaryGoldBtn}
                            onClick={() => setBatchForm((open) => !open)}
                            disabled={saving}
                        >
                            Receive batch
                        </button>
                        <button
                            className={styles.primaryGoldBtn}
                            onClick={() => setBottleForm((open) => !open)}
                            disabled={saving || batches.length === 0}
                        >
                            Register bottle
                        </button>
                    </div>
                </header>

                {error && <p role="alert">{error}</p>}
                {notice && <p role="status">{notice}</p>}
                {role === "" && (
                    <p role="alert">Your role could not be read. The API will enforce inventory access.</p>
                )}

                {batchForm && (
                    <form onSubmit={submitBatch} className={styles.glassCard}>
                        <h2>Receive inventory batch</h2>
                        <label>
                            Product
                            <select name="productId" className={styles.selectInput} required defaultValue="">
                                <option value="" disabled>Select a product</option>
                                {products.map((product) => (
                                    <option key={product.id} value={product.id}>
                                        {product.name} (ID {product.id})
                                    </option>
                                ))}
                            </select>
                        </label>{" "}
                        <label>Batch number <input name="batchNumber" required maxLength={80} /></label>{" "}
                        <label>Quantity <input name="quantity" type="number" min="1" required /></label>{" "}
                        <label>Received <input name="receivedDate" type="date" required defaultValue={new Date().toISOString().slice(0, 10)} /></label>{" "}
                        <label>Expiry <input name="expiryDate" type="date" /></label>{" "}
                        <button className={styles.primaryGoldBtn} disabled={saving || products.length === 0}>
                            Save batch
                        </button>
                    </form>
                )}

                {bottleForm && (
                    <form onSubmit={submitBottle} className={styles.glassCard}>
                        <h2>Register bottle into a batch</h2>
                        <label>
                            Batch
                            <select name="batchId" className={styles.selectInput} required defaultValue="">
                                <option value="" disabled>Select a batch</option>
                                {batches.map((batch) => (
                                    <option key={batch.id} value={batch.id}>
                                        {batch.batchNumber} · {productNames.get(batch.productId) || `Product ${batch.productId}`}
                                    </option>
                                ))}
                            </select>
                        </label>{" "}
                        <label>Bottle code <input name="bottleCode" required maxLength={80} /></label>{" "}
                        <label>Initial quantity (ml) <input name="initialQuantityMl" type="number" min="1" required /></label>{" "}
                        <button className={styles.primaryGoldBtn} disabled={saving}>Save bottle</button>
                    </form>
                )}
            </section>

            <nav className={styles.tabsBar} aria-label="Inventory views">
                {(["bottles", "batches", "movements"] as const).map((value) => (
                    <button
                        key={value}
                        className={`${styles.tabBtn} ${tab === value ? styles.tabBtnActive : ""}`}
                        onClick={() => setTab(value)}
                    >
                        {value[0].toUpperCase() + value.slice(1)}
                    </button>
                ))}
                <input
                    aria-label="Search inventory"
                    className={styles.searchInput}
                    placeholder="Search"
                    value={search}
                    onChange={(event) => setSearch(event.target.value)}
                />
            </nav>

            <section className={styles.tableCard}>
                {loading ? (
                    <p>Loading inventory…</p>
                ) : tab === "bottles" ? (
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr><th>Bottle</th><th>Product</th><th>Batch</th><th>Status</th><th>Remaining</th><th>Machine / slot</th><th>Actions</th></tr>
                            </thead>
                            <tbody>
                                {filteredBottles.map((bottle) => (
                                    <tr className={styles.tableRow} key={bottle.id}>
                                        <td className={styles.tableCell}>{bottle.bottleCode} (#{bottle.id})</td>
                                        <td className={styles.tableCell}>{productNames.get(bottle.productId) || `Product ${bottle.productId}`}</td>
                                        <td className={styles.tableCell}>{batchNumbers.get(bottle.batchId) || `#${bottle.batchId}`}</td>
                                        <td className={styles.tableCell}>{bottle.status}</td>
                                        <td className={styles.tableCell}>{bottle.remainingQuantityMl} / {bottle.initialQuantityMl} ml</td>
                                        <td className={styles.tableCell}>{bottle.machineId ?? "—"} / {bottle.slotId ?? "—"}</td>
                                        <td className={styles.tableCell}>
                                            {canAdjust && (
                                                <button className={styles.actionButton} disabled={saving} onClick={() => adjustBottle(bottle)}>
                                                    Adjust
                                                </button>
                                            )}{" "}
                                            <button className={styles.actionButton} disabled={saving} onClick={() => changeStatus(bottle, "DAMAGED")}>
                                                Mark damaged
                                            </button>{" "}
                                            <button className={styles.actionButton} disabled={saving} onClick={() => changeStatus(bottle, "EXPIRED")}>
                                                Mark expired
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                                {filteredBottles.length === 0 && <tr><td className={styles.tableCell} colSpan={7}>No bottles returned by the API.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                ) : tab === "batches" ? (
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr><th>Batch</th><th>Product</th><th>Quantity</th><th>Received</th><th>Expiry</th></tr>
                            </thead>
                            <tbody>
                                {filteredBatches.map((batch) => (
                                    <tr className={styles.tableRow} key={batch.id}>
                                        <td className={styles.tableCell}>{batch.batchNumber} (#{batch.id})</td>
                                        <td className={styles.tableCell}>{productNames.get(batch.productId) || `Product ${batch.productId}`}</td>
                                        <td className={styles.tableCell}>{batch.quantity}</td>
                                        <td className={styles.tableCell}>{dateLabel(batch.receivedDate)}</td>
                                        <td className={styles.tableCell}>{dateLabel(batch.expiryDate)}</td>
                                    </tr>
                                ))}
                                {filteredBatches.length === 0 && <tr><td className={styles.tableCell} colSpan={5}>No batches returned by the API.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                ) : (
                    <div className={styles.tableScrollContainer}>
                        <table className={styles.table}>
                            <thead className={styles.tableHead}>
                                <tr><th>When</th><th>Movement</th><th>Bottle</th><th>Slot</th><th>Quantity (ml)</th><th>Before → after</th><th>Reason</th></tr>
                            </thead>
                            <tbody>
                                {filteredMovements.map((movement) => (
                                    <tr className={styles.tableRow} key={movement.id}>
                                        <td className={styles.tableCell}>{timeLabel(movement.performedAt)}</td>
                                        <td className={styles.tableCell}>{movement.movementType}</td>
                                        <td className={styles.tableCell}>#{movement.bottleId}</td>
                                        <td className={styles.tableCell}>{movement.slotId ?? "—"}</td>
                                        <td className={styles.tableCell}>{movement.quantityMl}</td>
                                        <td className={styles.tableCell}>{movement.quantityBeforeMl} → {movement.quantityAfterMl}</td>
                                        <td className={styles.tableCell}>{movement.reason}</td>
                                    </tr>
                                ))}
                                {filteredMovements.length === 0 && <tr><td className={styles.tableCell} colSpan={7}>No movements returned by the API.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </main>
    );
}
