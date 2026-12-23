import { useEffect, useState } from "react";
import {
  X,
  Printer,
  Pencil,
  Check,
  Search,
  Loader,
  Lock,
  Banknote,
  ArrowLeftRight,
  CreditCard,
  Building2,
  User,
  Receipt,
  Calendar,
  Store,
  UserCheck,
  RotateCcw,
} from "lucide-react";
import toast from "react-hot-toast";

import { formatDecimal } from "../../utils/formatData";
import useInvoiceSiigo from "../../hooks/siigo/useInvoice";
import useCustomerSiigo from "../../hooks/siigo/useCustomer";

const DEFAULT_CUSTOMER = {
  id: "36faa3ab-12cf-45b8-b144-d3c91e6731d2",
  identification: "222222222222",
  name: "Consumidor Final",
  address: "Sin Dirección",
};

const EDITABLE_STATUSES = ["pending", "failed"];

const formatCustomerName = (name) =>
  Array.isArray(name) ? name.filter(Boolean).join(" ") : name || "Consumidor Final";

const isInvoiceEditable = (invoice) => {
  if (!invoice) return false;
  const rawCufe = String(invoice.cufe || "").trim();
  const hasValidCufe =
    rawCufe.length > 20 && !["Pendiente...", "No aplica", ""].includes(rawCufe);
  return EDITABLE_STATUSES.includes(invoice.status) && !hasValidCufe;
};

const getStatusBadgeClasses = (status) => {
  if (status === "active" || status === "synchronized") {
    return "bg-green-100 text-green-800 border-green-200";
  }
  if (status === "credited") {
    return "bg-yellow-200 text-yellow-900 border-yellow-300";
  }
  if (status === "pending" || status === "syncing") {
    return "bg-amber-100 text-amber-800 border-amber-200";
  }
  return "bg-red-100 text-red-800 border-red-200";
};

const PAYMENT_METHODS = [
  { key: "receipt_cash", label: "Efectivo", icon: Banknote },
  { key: "receipt_transfer", label: "Transferencia", icon: ArrowLeftRight },
  { key: "receipt_davivienda", label: "Davivienda", icon: Building2 },
  { key: "receipt_datafono", label: "Datáfono", icon: CreditCard },
];

export default function InvoiceDetailPanel({ invoice, onClose, onPrint, onInvoiceUpdated }) {
  const { isLoading: isSaving, PUT_InvoicePOS } = useInvoiceSiigo();
  const { isLoading: isSearchingCustomer, GET_CustomerSiigoByIdentification } = useCustomerSiigo();

  const [editingPayment, setEditingPayment] = useState(false);
  const [paymentDraft, setPaymentDraft] = useState({
    receipt_cash: 0,
    receipt_transfer: 0,
    receipt_davivienda: 0,
    receipt_datafono: 0,
  });

  const [editingCustomer, setEditingCustomer] = useState(false);
  const [searchDoc, setSearchDoc] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [customerDraft, setCustomerDraft] = useState(null);

  useEffect(() => {
    if (!invoice) return;
    setEditingPayment(false);
    setEditingCustomer(false);
    setSearchResults([]);
    setSearchDoc(invoice.cc || "");
    setPaymentDraft({
      receipt_cash: Number(invoice.receipt_cash || 0),
      receipt_transfer: Number(invoice.receipt_transfer || 0),
      receipt_davivienda: Number(invoice.receipt_davivienda || 0),
      receipt_datafono: Number(invoice.receipt_datafono || 0),
    });
    setCustomerDraft({
      id: invoice.customer || DEFAULT_CUSTOMER.id,
      identification: invoice.cc || DEFAULT_CUSTOMER.identification,
      name: invoice.client || DEFAULT_CUSTOMER.name,
      address: invoice.address_client || DEFAULT_CUSTOMER.address,
    });
  }, [invoice]);

  useEffect(() => {
    if (!invoice) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [invoice, onClose]);

  if (!invoice) return null;

  const editable = isInvoiceEditable(invoice);
  const invoiceTotal = Number(Number(invoice.total || 0).toFixed(2));
  const items = invoice.invoiceItem || [];

  const draftSum = Number(
    (
      Number(paymentDraft.receipt_cash || 0) +
      Number(paymentDraft.receipt_transfer || 0) +
      Number(paymentDraft.receipt_davivienda || 0) +
      Number(paymentDraft.receipt_datafono || 0)
    ).toFixed(2)
  );
  const paymentDiff = Number((invoiceTotal - draftSum).toFixed(2));
  const hasNegativePayment = Object.values(paymentDraft).some((v) => Number(v) < 0 || Number.isNaN(Number(v)));
  const isPaymentValid = !hasNegativePayment && Math.abs(paymentDiff) <= 0.01;

  const openPaymentEditor = (presetKey = null) => {
    if (!editable) return;
    if (presetKey) {
      setPaymentDraft({
        receipt_cash: presetKey === "receipt_cash" ? invoiceTotal : 0,
        receipt_transfer: presetKey === "receipt_transfer" ? invoiceTotal : 0,
        receipt_davivienda: presetKey === "receipt_davivienda" ? invoiceTotal : 0,
        receipt_datafono: presetKey === "receipt_datafono" ? invoiceTotal : 0,
      });
    } else {
      setPaymentDraft({
        receipt_cash: Number(invoice.receipt_cash || 0),
        receipt_transfer: Number(invoice.receipt_transfer || 0),
        receipt_davivienda: Number(invoice.receipt_davivienda || 0),
        receipt_datafono: Number(invoice.receipt_datafono || 0),
      });
    }
    setEditingPayment(true);
  };

  const applyFullMethod = (targetKey) => {
    setPaymentDraft({
      receipt_cash: targetKey === "receipt_cash" ? invoiceTotal : 0,
      receipt_transfer: targetKey === "receipt_transfer" ? invoiceTotal : 0,
      receipt_davivienda: targetKey === "receipt_davivienda" ? invoiceTotal : 0,
      receipt_datafono: targetKey === "receipt_datafono" ? invoiceTotal : 0,
    });
  };

  const handlePaymentInput = (key, rawValue) => {
    const parsed = rawValue === "" ? 0 : Number(rawValue);
    setPaymentDraft((prev) => ({
      ...prev,
      [key]: Number.isFinite(parsed) ? parsed : 0,
    }));
  };

  const handleSavePayments = async () => {
    if (!editable || !isPaymentValid) return;

    const updated = await PUT_InvoicePOS(invoice.id, {
      receipt_cash: Number(paymentDraft.receipt_cash || 0),
      receipt_transfer: Number(paymentDraft.receipt_transfer || 0),
      receipt_davivienda: Number(paymentDraft.receipt_davivienda || 0),
      receipt_datafono: Number(paymentDraft.receipt_datafono || 0),
    });

    if (updated) {
      onInvoiceUpdated?.({
        ...invoice,
        ...updated,
      });
      setEditingPayment(false);
    }
  };

  const openCustomerEditor = () => {
    if (!editable) return;
    setSearchDoc(invoice.cc || "");
    setSearchResults([]);
    setCustomerDraft({
      id: invoice.customer || DEFAULT_CUSTOMER.id,
      identification: invoice.cc || DEFAULT_CUSTOMER.identification,
      name: invoice.client || DEFAULT_CUSTOMER.name,
      address: invoice.address_client || DEFAULT_CUSTOMER.address,
    });
    setEditingCustomer(true);
  };

  const handleSearchCustomer = async () => {
    const term = searchDoc.trim();
    if (!term) return;

    const result = await GET_CustomerSiigoByIdentification(term);
    if (!result || result.length === 0) {
      toast.error("Cliente no encontrado en Siigo con ese documento");
      setSearchResults([]);
      return;
    }
    setSearchResults(result);
  };

  const handleSelectCustomerResult = (client) => {
    setCustomerDraft({
      id: client?.id || DEFAULT_CUSTOMER.id,
      identification: client?.identification || searchDoc.trim(),
      name: formatCustomerName(client?.name),
      address: client?.address?.address || "Sin Dirección",
    });
    setSearchDoc(client?.identification || "");
    setSearchResults([]);
  };

  const handleSetDefaultCustomer = () => {
    setCustomerDraft({ ...DEFAULT_CUSTOMER });
    setSearchDoc(DEFAULT_CUSTOMER.identification);
    setSearchResults([]);
  };

  const handleSaveCustomer = async () => {
    if (!editable || !customerDraft) return;

    const updated = await PUT_InvoicePOS(invoice.id, {
      customer: customerDraft.id,
      customer_name: customerDraft.name,
      customer_cc: customerDraft.identification,
      customer_address: customerDraft.address,
    });

    if (updated) {
      onInvoiceUpdated?.({
        ...invoice,
        ...updated,
      });
      setEditingCustomer(false);
    }
  };

  const activePaymentMethods = PAYMENT_METHODS.filter(
    (m) => Number(invoice[m.key] || 0) > 0
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        className="relative w-full max-w-2xl bg-gray-50 h-full overflow-y-auto shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Encabezado */}
        <header className="sticky top-0 z-20 bg-[#841A1A] text-amber-100 px-6 py-4 flex items-start justify-between gap-4 shadow">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Receipt size={20} className="shrink-0" />
              <h2 className="text-lg font-bold truncate">{invoice.code}</h2>
              <span
                className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${getStatusBadgeClasses(
                  invoice.status
                )}`}
              >
                {invoice.status}
              </span>
            </div>
            <p className="text-xs text-amber-100/80 mt-1">
              Detalle completo de la factura · {invoice.created_at}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onPrint?.(invoice)}
              className="bg-amber-100 text-[#841A1A] hover:bg-amber-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition"
              title="Imprimir factura"
            >
              <Printer size={15} />
              Imprimir
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-white/15 text-amber-100 cursor-pointer transition"
              title="Cerrar panel"
            >
              <X size={20} />
            </button>
          </div>
        </header>

        {/* Cuerpo */}
        <div className="p-6 space-y-5 flex-1">
          {/* Banner de estado de edición */}
          {editable ? (
            <div className="bg-amber-50 border border-amber-200 text-amber-900 rounded-lg px-4 py-2.5 text-xs flex items-center gap-2">
              <Pencil size={15} className="shrink-0 text-amber-700" />
              <span>
                Factura aún no electrónica (<strong>{invoice.status}</strong>). Puedes editar el
                cliente y los métodos de pago antes de que sea sincronizada.
              </span>
            </div>
          ) : (
            <div className="bg-gray-100 border border-gray-200 text-gray-600 rounded-lg px-4 py-2.5 text-xs flex items-center gap-2">
              <Lock size={15} className="shrink-0 text-gray-500" />
              <span>
                Esta factura ya fue emitida electrónicamente o está en sincronización (
                <strong>{invoice.status}</strong>). Solo lectura.
              </span>
            </div>
          )}

          {/* Información general */}
          <section className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
              Información general
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
              <div className="flex items-start gap-2">
                <Store size={16} className="text-[#841A1A] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Caja / Punto de venta</p>
                  <p className="font-semibold text-gray-800">{invoice.caja || "—"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <UserCheck size={16} className="text-[#841A1A] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Vendedor</p>
                  <p className="font-semibold text-gray-800">{invoice.vendedor || "—"}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <Calendar size={16} className="text-[#841A1A] mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-gray-500">Fecha</p>
                  <p className="font-semibold text-gray-800">{invoice.created_at || "—"}</p>
                </div>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-gray-100 text-xs">
              <span className="text-gray-500 font-medium">CUFE: </span>
              <span className="font-mono text-gray-700 break-all">
                {invoice.cufe || "Pendiente..."}
              </span>
            </div>
          </section>

          {/* Cliente */}
          <section className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <User size={16} className="text-[#841A1A]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Cliente
                </h3>
              </div>
              {editable && !editingCustomer && (
                <button
                  type="button"
                  onClick={openCustomerEditor}
                  className="text-xs font-semibold text-[#841A1A] hover:bg-red-50 border border-[#841A1A]/30 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition"
                >
                  <Pencil size={13} />
                  Editar cliente
                </button>
              )}
            </div>

            {!editingCustomer ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                <div>
                  <p className="text-xs text-gray-500">Nombre</p>
                  <p className="font-semibold text-gray-800">
                    {invoice.client || "Consumidor Final"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">CC / NIT</p>
                  <p className="font-semibold text-gray-800">
                    {invoice.cc || "222222222222"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-gray-500">Dirección</p>
                  <p className="font-semibold text-gray-800">
                    {invoice.address_client || "Sin Dirección"}
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type="text"
                      value={searchDoc}
                      onChange={(e) => setSearchDoc(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          handleSearchCustomer();
                        }
                      }}
                      placeholder="Buscar por documento (CC / NIT)..."
                      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#841A1A]/30 focus:border-[#841A1A]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleSearchCustomer}
                    disabled={isSearchingCustomer || !searchDoc.trim()}
                    className="bg-[#841A1A] text-amber-100 hover:bg-[#6c1414] disabled:opacity-50 px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition"
                  >
                    {isSearchingCustomer ? (
                      <Loader size={14} className="animate-spin" />
                    ) : (
                      <Search size={14} />
                    )}
                    Buscar en Siigo
                  </button>
                  <button
                    type="button"
                    onClick={handleSetDefaultCustomer}
                    className="border border-gray-300 text-gray-700 hover:bg-gray-100 px-3 py-2 rounded-lg text-xs font-medium flex items-center justify-center gap-1 cursor-pointer transition"
                    title="Restablecer a Consumidor Final"
                  >
                    <RotateCcw size={13} />
                    Consumidor Final
                  </button>
                </div>

                {searchResults.length > 0 && (
                  <ul className="border border-gray-200 rounded-lg divide-y divide-gray-100 max-h-44 overflow-y-auto bg-gray-50">
                    {searchResults.map((c) => (
                      <li
                        key={c.id}
                        onClick={() => handleSelectCustomerResult(c)}
                        className="p-2.5 hover:bg-amber-50 cursor-pointer transition"
                      >
                        <div className="text-sm font-semibold text-gray-800">
                          {formatCustomerName(c.name)}
                        </div>
                        <div className="text-xs text-gray-600">
                          CC/NIT: {c.identification} · {c.address?.address || "Sin Dirección"}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                {customerDraft && (
                  <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 text-xs space-y-1">
                    <p className="font-bold text-amber-900 uppercase tracking-wide text-[11px]">
                      Cliente seleccionado
                    </p>
                    <p className="text-gray-800">
                      <span className="font-semibold">Nombre:</span> {customerDraft.name}
                    </p>
                    <p className="text-gray-800">
                      <span className="font-semibold">CC / NIT:</span> {customerDraft.identification}
                    </p>
                    <p className="text-gray-800">
                      <span className="font-semibold">Dirección:</span> {customerDraft.address}
                    </p>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingCustomer(false)}
                    disabled={isSaving}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 border border-gray-300 hover:bg-gray-100 cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCustomer}
                    disabled={isSaving || !customerDraft}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#841A1A] text-amber-100 hover:bg-[#6c1414] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer transition"
                  >
                    {isSaving ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
                    Guardar cliente
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Métodos de pago */}
          <section className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div className="flex items-center gap-2">
                <Banknote size={16} className="text-[#841A1A]" />
                <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                  Métodos de pago
                </h3>
              </div>
              {editable && !editingPayment && (
                <button
                  type="button"
                  onClick={() => openPaymentEditor()}
                  className="text-xs font-semibold text-[#841A1A] hover:bg-red-50 border border-[#841A1A]/30 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition"
                >
                  <Pencil size={13} />
                  Editar pagos
                </button>
              )}
            </div>

            {!editingPayment ? (
              <div className="space-y-2">
                {activePaymentMethods.length > 0 ? (
                  activePaymentMethods.map(({ key, label, icon: Icon }) => {
                    const amount = Number(invoice[key] || 0);
                    const quickTarget =
                      key === "receipt_cash"
                        ? { key: "receipt_transfer", label: "Cambiar a Transferencia" }
                        : key === "receipt_transfer"
                        ? { key: "receipt_cash", label: "Cambiar a Efectivo" }
                        : null;

                    return (
                      <div
                        key={key}
                        className="flex items-center justify-between gap-3 p-3 rounded-lg bg-gray-50 border border-gray-200"
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="p-2 rounded-lg bg-[#841A1A]/10 text-[#841A1A]">
                            <Icon size={16} />
                          </div>
                          <div>
                            <p className="text-sm font-semibold text-gray-800">{label}</p>
                            <p className="text-xs text-gray-500">
                              {formatDecimal(amount, true)}
                            </p>
                          </div>
                        </div>

                        {editable && (
                          <div className="flex items-center gap-1.5">
                            {quickTarget && (
                              <button
                                type="button"
                                onClick={() => openPaymentEditor(quickTarget.key)}
                                className="text-xs font-semibold text-[#841A1A] bg-amber-100/80 hover:bg-amber-200 px-2.5 py-1.5 rounded-lg flex items-center gap-1 cursor-pointer transition"
                                title={quickTarget.label}
                              >
                                <ArrowLeftRight size={13} />
                                {quickTarget.label}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => openPaymentEditor()}
                              className="p-1.5 rounded-lg text-gray-600 hover:bg-gray-200 hover:text-[#841A1A] cursor-pointer transition"
                              title={`Editar ${label}`}
                            >
                              <Pencil size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <p className="text-xs text-gray-500 italic">
                    No hay métodos de pago registrados.
                  </p>
                )}

                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-gray-100 text-xs">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Total pagado:</span>
                    <span className="font-semibold text-gray-800">
                      {formatDecimal(invoice.total_payment || 0, true)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Cambio:</span>
                    <span className="font-semibold text-gray-800">
                      {formatDecimal(invoice.repay || 0, true)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="space-y-3">
                {/* Atajos rápidos */}
                <div className="flex flex-wrap gap-1.5">
                  <span className="text-[11px] text-gray-500 w-full">Cambio rápido (100%):</span>
                  {PAYMENT_METHODS.map(({ key, label }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => applyFullMethod(key)}
                      className="text-xs font-medium px-2.5 py-1 rounded-md border border-[#841A1A]/30 text-[#841A1A] hover:bg-amber-100 cursor-pointer transition"
                    >
                      Todo {label}
                    </button>
                  ))}
                </div>

                {/* Inputs de métodos de pago */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {PAYMENT_METHODS.map(({ key, label, icon: Icon }) => (
                    <label key={key} className="block">
                      <span className="text-xs font-medium text-gray-700 flex items-center gap-1.5 mb-1">
                        <Icon size={13} className="text-[#841A1A]" />
                        {label}
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={paymentDraft[key]}
                        onChange={(e) => handlePaymentInput(key, e.target.value)}
                        className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#841A1A]/30 focus:border-[#841A1A]"
                      />
                    </label>
                  ))}
                </div>

                {/* Validación de suma */}
                <div
                  className={`rounded-lg px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2 border ${
                    isPaymentValid
                      ? "bg-green-50 border-green-200 text-green-800"
                      : "bg-red-50 border-red-200 text-red-800"
                  }`}
                >
                  <span>
                    Total factura: <strong>{formatDecimal(invoiceTotal, true)}</strong>
                  </span>
                  <span>
                    Suma ingresada: <strong>{formatDecimal(draftSum, true)}</strong>
                  </span>
                  {!isPaymentValid && (
                    <span className="font-semibold">
                      {paymentDiff > 0
                        ? `Faltan ${formatDecimal(paymentDiff, true)}`
                        : `Excede por ${formatDecimal(Math.abs(paymentDiff), true)}`}
                    </span>
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setEditingPayment(false)}
                    disabled={isSaving}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold text-gray-700 border border-gray-300 hover:bg-gray-100 cursor-pointer transition"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleSavePayments}
                    disabled={isSaving || !isPaymentValid}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#841A1A] text-amber-100 hover:bg-[#6c1414] disabled:opacity-50 flex items-center gap-1.5 cursor-pointer transition"
                  >
                    {isSaving ? <Loader size={14} className="animate-spin" /> : <Check size={14} />}
                    Guardar pagos
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Productos */}
          <section className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
              Productos ({items.length})
            </h3>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-gray-200 text-gray-500 uppercase">
                    <th className="py-2 pr-2">Producto</th>
                    <th className="py-2 px-2 text-right">Cant.</th>
                    <th className="py-2 px-2 text-right">V. Unit</th>
                    <th className="py-2 px-2 text-right">IVA</th>
                    <th className="py-2 pl-2 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 text-gray-700">
                  {items.length > 0 ? (
                    items.map((item, index) => {
                      const itemTax =
                        Number(item.tax19 || 0) > 0
                          ? `19% (${formatDecimal(item.tax19, true)})`
                          : Number(item.tax5 || 0) > 0
                          ? `5% (${formatDecimal(item.tax5, true)})`
                          : "0%";

                      return (
                        <tr key={index}>
                          <td className="py-2 pr-2">
                            <p className="font-medium text-gray-800">{item.product_name}</p>
                            {item.product_barcode && (
                              <p className="text-[11px] text-gray-400 font-mono">
                                {item.product_barcode}
                              </p>
                            )}
                          </td>
                          <td className="py-2 px-2 text-right font-medium">{item.quantity}</td>
                          <td className="py-2 px-2 text-right">
                            {formatDecimal(item.unit_price, true)}
                          </td>
                          <td className="py-2 px-2 text-right text-gray-500">{itemTax}</td>
                          <td className="py-2 pl-2 text-right font-semibold text-gray-800">
                            {formatDecimal(item.total, true)}
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-gray-400">
                        Sin productos registrados
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* Resumen financiero */}
          <section className="bg-white rounded-xl border border-gray-200 p-4 shadow-xs">
            <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-3">
              Resumen de totales
            </h3>
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-gray-600">
                <span>Subtotal</span>
                <span>{formatDecimal(invoice.subtotal || 0, true)}</span>
              </div>
              {Number(invoice.tax0 || 0) > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>IVA 0%</span>
                  <span>{formatDecimal(invoice.tax0, true)}</span>
                </div>
              )}
              {Number(invoice.tax5 || 0) > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>IVA 5%</span>
                  <span>{formatDecimal(invoice.tax5, true)}</span>
                </div>
              )}
              {Number(invoice.tax19 || 0) > 0 && (
                <div className="flex justify-between text-gray-600">
                  <span>IVA 19%</span>
                  <span>{formatDecimal(invoice.tax19, true)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-[#841A1A] pt-2 mt-2 border-t border-gray-200">
                <span>Total</span>
                <span>{formatDecimal(invoice.total || 0, true)}</span>
              </div>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
}
