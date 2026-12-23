import { useState, useMemo, useEffect, useRef } from "react"
import { Barcode, Loader, Loader2, ShoppingCart, Trash2, Edit, Check, X, Plus } from "lucide-react"

import OpenCloseCash from "./cash sale/OpenCloseCash"
import DecodeToken from "../../api/decode"
import ClientSearch from "./cash sale/ClientSearch"
import useHandleInputChange from "../../utils/useHandleInputChange"
import { formatDecimal } from "../../utils/formatData"
import InvoiceModal from "../../components/shared/invoiceModal"
import InvoicePrinter from "../../components/shared/invoiceQzTry"

import {useDecodeScale, useDecodeNormal} from "./cash sale/useDecodeBarcode"

import useSalePoint from "../../hooks/sale/useSalePoint"
import useProductSiigo from "../../hooks/siigo/useProduct"
import useInvoiceSiigo from "../../hooks/siigo/useInvoice"
import useInvoiceResolution from "../../hooks/sale/useInvoiceResolution"
import { useSessionId } from "../../hooks/sale/useCashSession"
import toast from "react-hot-toast"
import moment from "moment-timezone"

import { Scanner } from "./cash sale/scanner"




export default function CashSale() {
    /*================================================================
      LLAMADA DE DATOS DEL SISTEMA
    ===================================================================*/
    const {isLoading, POST_InvoiceSiigo} = useInvoiceSiigo()
    const {isLoadingSearch, products, GET_ProductSiigoByCode, GET_ProductSiigoByName} = useProductSiigo()
    const {salePoints, GET_SalePoint} = useSalePoint()      
    const {sessionId, GET_SessionId, clearSessionId} = useSessionId() 
    const {invoicesResolution, GET_InvoiceResolution} = useInvoiceResolution()

    const [isModeDatafono, setModeDatafono] = useState(false)
    const [loadingProduct, setLoadingProduct] = useState(false)
    const inputScannerRef = useRef()
    const cashInputRef = useRef(null); 
    const transferInputRef = useRef(null);
    useEffect(() => {
        const focusInput = (e) => {
            if (!inputScannerRef.current || loadingProduct) return;

            const active = document.activeElement;

            // Si el elemento activo es un input, textarea o select → NO ROBAR FOCO
            const isTypingField =
                ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName);

            if (isTypingField) {
                // Solo dejar que tome el foco si ES el input del escáner
                if (active !== inputScannerRef.current) return;
            }

            // Caso contrario → forzar foco al escáner
            inputScannerRef.current.focus();
        };

        // Usar solo keydown de ESCÁNER → evitar uso normal del teclado
        window.addEventListener("keydown", focusInput);

        return () => window.removeEventListener("keydown", focusInput);
    }, [loadingProduct]);
    // ... useEffect para el focus del escáner (existing)

    // NUEVO useEffect PARA ATAJOS DE PAGO
    useEffect(() => {
        const handlePaymentShortcuts = (e) => {
            // Asegúrate de que Ctrl (o Cmd en Mac) esté presionado
            if (!e.ctrlKey && !e.metaKey) return; 

            // Determinar a qué input dirigir el foco
            let targetRef = null;

            if (e.key === 'e' || e.key === 'E') {
                targetRef = cashInputRef;
            } else if (e.key === 'b' || e.key === 'B') {
                targetRef = transferInputRef;
            }

            if (targetRef && targetRef.current) {
                e.preventDefault(); // Previene el comportamiento por defecto (ej. buscar en el navegador)
                targetRef.current.focus();
                // Opcional: Seleccionar el texto actual para facilitar la sobreescritura
                targetRef.current.select(); 
            }
        };

        window.addEventListener("keydown", handlePaymentShortcuts);

        return () => window.removeEventListener("keydown", handlePaymentShortcuts);
    }, []); // El array de dependencias vacío asegura que se ejecute solo una vez al montar

    // ... lógica de cliente, fechas, token



    const today = moment().tz("America/Bogota").format("YYYY-MM-DD");
    const token = DecodeToken()     
    const sp = useMemo(() => { return salePoints?.find(sp => sp.user === token.id)}, [salePoints, token?.id])  //Punto de venta del usuario]
    const isDirectSiigo = sp ? Boolean(sp.direct_invoicing ?? true) : true
    const resolution = invoicesResolution?.find( ir => ir.sale_point === sp?.id)
    //console.log("Resolucion de fatura: ", resolution)
    const wh = sp?.warehouse
    const user = token?.id

    useEffect (() => {
        if(!resolution) {
            GET_InvoiceResolution()
        }
    }, [resolution, invoicesResolution])

    const lastFetchedSessionKeyRef = useRef(null);
    useEffect(() => {
        if (!sp || sp?.status !== "open") {
            lastFetchedSessionKeyRef.current = null;
            clearSessionId();
            return;
        }

        const sessionKey = `${sp.id}-${sp.opened_at || "open"}`;
        if (lastFetchedSessionKeyRef.current === sessionKey) return;

        lastFetchedSessionKeyRef.current = sessionKey;
        GET_SessionId(sp.id);
    }, [sp?.id, sp?.status, sp?.opened_at]);

    //console.log("Punto de venta:", sp);
    //console.log("Sesión activa:", sessionId);

    async function retrySession() {
        return await GET_SessionId(sp?.id)
    }
    async function retryResolution() {
        await GET_InvoiceResolution()
    }

    /*=======================================================================
      ESTRUCURA DE DATOS PARA LA GENERACION DE FACTURA 
    =========================================================================*/
    const initalData = {
        document: { id: ""},
        date: today,
        customer: null,
        cost_center: "",
        stamp: { send: true },
        mail: { send: false },
        observations: "Venta realizada en punto de venta",
        payments: [],
        globaldiscounts: [
            {
                id: "",
                percentage: "",
                value: ""
            }
        ],
        additional_fields: {},

        //Para mi pos
        customerName: "",
        customerCC: "",
        customerAddress: "",
        sale_point: "",
        cash_session: "",

        receipt_cash: 0,
        receipt_transfer: 0,
        receipt_davivienda: 0,
        receipt_datafono: 0,
        total_payment: 0,
        repay: 0,

        subtotal: "",
        tax0: 0,
        tax5: "",
        tax19: "",
        total: ""

    }
    const [isBuildInvoice, setBuildInvoice] = useState(initalData)
 
    /*=======================================================================
      PROCESOS PARA EL REGISTRO DE VENTA DE PRODUCTOS 
    =========================================================================*/
    // Estado inicial
    const initialTabs = () => {
        const savedTabs = localStorage.getItem("cashSaleTabs");
        if (savedTabs) {
            try {
        const submittedTabId = activeTab.id;
                const parsedTabs = JSON.parse(savedTabs);
                // Opcional: Si el backup está vacío, retornar el estado inicial
                if (parsedTabs && parsedTabs.length > 0) {
                    return parsedTabs;
                }
            } catch (error) {
                console.error("Error al parsear tabs de localStorage", error);
                // Si hay un error, se ignora el backup y se usa el estado inicial
            }
        }
        // Estado inicial de fallback
        return [{ id: Date.now(), name: "Venta 1", cart: [], client: null }];
    };

    const [tabs, setTabs] = useState(initialTabs)
    useEffect(() => {
        localStorage.setItem("cashSaleTabs", JSON.stringify(tabs));
    }, [tabs]);
    const [activeTabId, setActiveTabId] = useState(tabs[0]?.id || Date.now()) //Pestaña activa
    const [barcode, setBarcode] = useState("") // Codigo escaneado
    const [name, setName] = useState("")

    // Estado para edición del nombre de la pestaña
    const [editingTabId, setEditingTabId] = useState(null);
    const [editingTabName, setEditingTabName] = useState("");

    // Calcular consecutivo por defecto para nueva pestaña ("Venta 1", "Venta 2", ...)
    const getNextTabName = (currentTabs) => {
        const numbers = currentTabs
            .map((t) => {
                const match = t.name?.match(/^Venta\s+(\d+)$/i);
                return match ? parseInt(match[1], 10) : null;
            })
            .filter((n) => n !== null);
        const nextNumber = numbers.length > 0 ? Math.max(...numbers) + 1 : currentTabs.length + 1;
        return `Venta ${nextNumber}`;
    };

    // Añadir / Eliminar pestañas
    const addTab = () => {
        const newTab = { 
            id: Date.now(), 
            name: getNextTabName(tabs), 
            cart: [], 
            client: null 
        };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
    };

    const closeTab = (id, e) => {
        if (e) e.stopPropagation();
        if (tabs.length === 1) return; // siempre una pestaña
        setTabs((prev) => {
            const newTabs = prev.filter((t) => t.id !== id);
            if (activeTabId === id) {
                const index = prev.findIndex((t) => t.id === id);
                const nextActive = newTabs[index] || newTabs[index - 1] || newTabs[0];
                if (nextActive) setActiveTabId(nextActive.id);
            }
            return newTabs;
        });
        if (editingTabId === id) {
            setEditingTabId(null);
            setEditingTabName("");
        }
    };

    // Funciones para edición del nombre de pestaña
    const handleStartEditing = (tab, e) => {
        if (e) e.stopPropagation();
        setEditingTabId(tab.id);
        setEditingTabName(tab.name);
        setActiveTabId(tab.id);
    };

    const handleSaveTabName = (id, e) => {
        if (e) e.stopPropagation();
        const trimmed = editingTabName.trim();
        if (trimmed) {
            setTabs((prev) =>
                prev.map((t) => (t.id === id ? { ...t, name: trimmed } : t))
            );
        }
        setEditingTabId(null);
        setEditingTabName("");
    };

    const handleCancelEditing = (e) => {
        if (e) e.stopPropagation();
        setEditingTabId(null);
        setEditingTabName("");
    };

    // Utils: actualizar pestaña
    const updateActiveTab = (updater) => {
        setTabs((prev) => prev.map((t) => (t.id === activeTabId ? updater(t) : t)));
    };
    // Por si necesitas eliminar un item del carrito
    const removeItem = (index) => {
        updateActiveTab((tab) => ({ ...tab, cart: tab.cart.filter((_, i) => i !== index) }));
    };



    // Manejar escaneo
    const handleScan = async (e) => {
        e.preventDefault();
        if (!barcode) return;

        const prefix = parseInt(barcode.slice(0, 2), 10);
        let product 
        if (barcode.length < 12 || prefix < 20 || prefix > 29) {
            setLoadingProduct(true)
            const productSiigo = await GET_ProductSiigoByCode(barcode)
            product = useDecodeNormal(productSiigo, wh, isModeDatafono)
        } else {
            setLoadingProduct(true)
            const productCode = barcode.slice(2, 7);
            const adjust_code = productCode.padStart(6, "0")
            setBarcode(adjust_code)
            const productSiigo = await GET_ProductSiigoByCode(adjust_code)
            //console.log(productSiigo)
            const weightDigits = barcode.slice(7, 12); // ejemplo: 00655 -> 0.655 kg
            let weight
            if (["UND", "unidad"].includes(productSiigo.unit)) {
                weight = parseInt(weightDigits, 10) 
                //console.log("unidad", weight)
            } else {
                weight = parseInt(weightDigits, 10) / 1000;
                //console.log("peso", weight)
            }
            product = useDecodeScale(productSiigo, weight, wh, isModeDatafono) 
        }

        if (!product) {
            toast.error("ERROR: Producto no existe ")
            return
        }

        console.log("Producto codificado de siigo", product)

   

        updateActiveTab((tab) => {
        // si es bascula => agregar siempre como item independiente (no sumar cantidades)
        if (product.isScale) {
            return { ...tab, cart: [...tab.cart, product] };
        }

        // para normal => si existe en carrito sumar cantidad
        const existingIndex = tab.cart.findIndex((it) => String(it.code) === String(product.code));
        if (existingIndex === -1) {
            return { ...tab, cart: [...tab.cart, product] };
        } else {
            const newCart = [...tab.cart];
            const found = { ...newCart[existingIndex] };
            found.quantity += 1
            found.subtotal = product.subtotal * found.quantity
            found.tax5 = found.tax5 > 0 ? Number( (found.subtotal * 0.05).toFixed(2) ) : 0; // si tu iva es por unidad ajustar según lógica
            found.tax19 = found.tax19 > 0 ? Number( (found.subtotal * 0.19).toFixed(2) ) : 0;
            found.total = found.subtotal + found.tax5 + found.tax19
            newCart[existingIndex] = found;
            return { ...tab, cart: newCart };
        }
        });

        setBarcode("");
        setLoadingProduct(false)
    };

    /*=======================================================================
      PROCESOS PARA CALCULAR EL RESUMEN DE VENTA 
    =========================================================================*/
    // Totales del tab activo
    const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0]
    const selectedCustomer = activeTab?.client || null
    const setSelectedCustomer = (customer, tabId = activeTabId) => {
        setTabs((prev) =>
            prev.map((t) => (t.id === tabId ? { ...t, client: customer } : t))
        );
    };
    //console.log("Cariito activo", activeTab)
    const subtotal = activeTab.cart.reduce((accumulated, item) => accumulated + item.subtotal, 0)
    const tax5Total = activeTab.cart.reduce((accumulated, item) => accumulated + item.tax5, 0)
    const tax19Total = activeTab.cart.reduce((accumulated, item) => accumulated + item.tax19, 0)
    const total = activeTab.cart.reduce((accumulated, item) => accumulated + item.total, 0)

    /* -- CONTROL DE PAGOS -- */
    const getCashMethodId = () => {
        if (!sp?.methods) return null;
        return sp?.methods?.find(m => m.name.toLowerCase().includes("efectivo"))?.id || null;
    };
    const getTransferMethodId = () => {
        if (!sp?.methods) return null;
        return sp?.methods?.find(m =>  m.name.toLowerCase().includes("bancolombia") )?.id || null;
    };
    const getDaviviendaMethodId = () => {
        if (!sp?.methods) return null;
        return sp?.methods?.find(m =>  m.name.toLowerCase().includes("davivienda") )?.id || null;
    };
    const getDatafonoMethodId = () => {
        if (!sp?.methods) return null;
        return sp?.methods?.find(m =>  m.name.toLowerCase().includes("datáfono") )?.id || null;
    }
    const cashMethodId = getCashMethodId();
    const transferMethodId = getTransferMethodId();
    const daviviendaMethodId = getDaviviendaMethodId();
    const datafonoMethodId = getDatafonoMethodId()

    const formatMoney = (value) => {
        if (value === null || value === undefined || value === "") return "0";
        const number = Number(value);
        if (isNaN(number)) return "0";
        const hasDecimals = number % 1 !== 0;
        return number.toLocaleString("es-CO", {
            minimumFractionDigits: hasDecimals ? 2 : 0,
            maximumFractionDigits: hasDecimals ? 2 : 0,
        });
    };

    const cleanNumber = (value) => {
        if (value === null || value === undefined || value === "") return 0;
        if (typeof value === "number") return value;

        const normalized = value.toString().replace(/\./g, "").replace(",", ".");
        return parseFloat(normalized) || 0;
    };

    const formatMoneyInput = (value, allowDecimals = true) => {
        if (value === null || value === undefined || value === "") return "";

        if (!allowDecimals) {
            const digitsOnly = value.toString().replace(/\D/g, "");
            if (!digitsOnly) return "";
            return Number(digitsOnly).toLocaleString("es-CO", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            });
        }
        
        let str = value.toString();
        
        if (!str.includes(",")) {
            const lastDotIdx = str.lastIndexOf(".");
            if (lastDotIdx !== -1) {
                const afterDot = str.slice(lastDotIdx + 1);
                const isDecimalDot = afterDot === "" || /^\d{1,2}$/.test(afterDot);
                if (isDecimalDot) {
                    str = str.slice(0, lastDotIdx) + "," + afterDot;
                }
            }
        }
        
        const parts = str.split(",");
        let integerPart = parts[0].replace(/\D/g, "");
        
        if (integerPart) {
            integerPart = Number(integerPart).toLocaleString("es-CO", {
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            });
        } else {
            integerPart = "0";
        }
        
        if (parts.length > 1) {
            const decimalPart = parts[1].replace(/\D/g, "").slice(0, 2);
            return integerPart + "," + decimalPart;
        }
        
        return integerPart;
    };

    const [paymentValues, setPaymentValues] = useState({}); //Valores ingresados en los metodos de pago
    const handlePaymentChange = (id, value) => {
        const isCash = id === cashMethodId || sp?.methods?.find(m => m.id === id)?.name?.toLowerCase().includes("efectivo");
        const formatted = formatMoneyInput(value, !isCash);
        setPaymentValues(prev => ({
            ...prev,
            [id]: formatted
        }));
    };
    //console.log("Valores del metodo de pago", paymentValues)

    const cash = cleanNumber(paymentValues[cashMethodId]);
    const davivienda = cleanNumber(paymentValues[daviviendaMethodId]);
    const transfer = cleanNumber(paymentValues[transferMethodId]);
    const datafono = cleanNumber(paymentValues[datafonoMethodId]);

    const repay = Math.max((cash + transfer + datafono + davivienda) - total, 0) // nunca negativo

    const receipt_cash =  parseFloat((cash - repay).toFixed(2)) === parseFloat(total.toFixed(2)) ? total : parseFloat((cash - repay).toFixed(2))
    //console.log("Recibido en efectivo: ", receipt_cash)
    const receipt_transfer = parseFloat(total.toFixed(2)) === transfer ? total : transfer
    //console.log("Recibido en transferencia: ", receipt_transfer)
    const receipt_davivienda = parseFloat(total.toFixed(2)) === davivienda ? total : davivienda
    //console.log("Recibido en davivienda: ", receipt_davivienda)
    const receipt_datafono = parseFloat(total.toFixed(2)) === datafono ? total : datafono
    //console.log("Recibido por datafono", receipt_datafono)
    const total_payment = receipt_cash + receipt_transfer + receipt_datafono + receipt_davivienda
    //console.log("Total recibido: ", total_payment)

    let payments = sp?.methods.map(m => {
        let value = 0;
        if (m.id === cashMethodId) value = receipt_cash 
        if (m.id === transferMethodId) value = receipt_transfer
        if (m.id === daviviendaMethodId) value = receipt_davivienda
        if (m.id === datafonoMethodId) value = receipt_datafono

        return { id: m.id, value: parseFloat(value.toFixed(2)), due_date: today };
    }).filter(p => p.value > 0);


    /*=======================================================================
      PROCESOS PARA IMPRIMIR FACTURA Y REGISTAR VENTA
    =========================================================================*/
    const [isInvoicePrinting, setIsInvoicePrinting] = useState(false);
    const isSubmittingRef = useRef(false);

    useEffect(() => {
        useHandleInputChange(setBuildInvoice, "document.id", resolution?.siigo_id)
        useHandleInputChange(setBuildInvoice, "customer", selectedCustomer)
        useHandleInputChange(setBuildInvoice, "cost_center", sp?.cost_center)
        useHandleInputChange(setBuildInvoice, "sale_point", sp?.id)
    }, [selectedCustomer, resolution, sp])

    // Confirmar pago: registrar venta + descontar stock + imprimir factura + limpiar carrito
    const handleConfirmPayment = async () => {
        if (isSubmittingRef.current || isLoading) return;
        isSubmittingRef.current = true;

        try {
        const submittedTabId = activeTab.id;

        let activeSessionId = sessionId;
        if (!activeSessionId) {
            activeSessionId = await retrySession();
            if (!activeSessionId) {
                return toast.error("No hay sesión de caja activa");
            }
        }

        if (!payments.length) {
            return toast.error("No hay métodos de pago")
        }

        if (!isBuildInvoice.document.id) {
            await retryResolution()
        }
        if (!selectedCustomer){
            return toast.error("No hay cliente seleccionado, intentalo de nuevo")
        }

        const hasElectronicPayment = receipt_transfer > 0 || receipt_datafono > 0 || receipt_davivienda > 0;
        const invoiceTotal = Number(total.toFixed(2));
        if (hasElectronicPayment) {
            const paymentsTotal = Number(payments.reduce((sum, p) => sum + Number(p.value || 0), 0).toFixed(2));
            if (Math.abs(paymentsTotal - invoiceTotal) > 0.01) {
                return toast.error("El total de los métodos de pago debe ser igual al total de la factura para transferencias o datáfono");
            }
        } else if (Number(receipt_cash.toFixed(2)) < invoiceTotal - 0.01) {
            return toast.error("El monto en efectivo no puede ser menor al total de la factura");
        }

        const itemsNotDian = activeTab.cart.filter(it => it.dian === 0)
        let paymentDian = payments
        if (itemsNotDian.length > 0 && receipt_transfer === 0 && receipt_datafono === 0 && receipt_davivienda === 0) {
            //console.log("Items que no van a la DIAN", itemsNotDian)
            const totalNotDian = itemsNotDian.reduce(
                (s, it) => s + (Number(it.total || 0)), 
                0
            )

            // 1. Encontrar el valor máximo
            const maxValue = Math.max(...payments.map(p => p.value))

            //console.log("Pago no DIAN", totalNotDian)
            //console.log("payments sin modificar: ", payments)

            // 2. Modificar solo el payment con mayor valor
            paymentDian = payments.map(p => {
                if (p.value === maxValue) {
                return {
                    ...p,
                    value: p.value - totalNotDian
                }
                }
                return p
            })

            //console.log("payments modificados: ", paymentDian)
        }
        

        // Crear los ítems para siigo
        let items = []
        if (receipt_transfer > 0 || receipt_datafono > 0 || receipt_davivienda > 0) {
            items = (activeTab?.cart || []).map((it) => ({
                code: it.code,
                description: it.description,
                quantity: it.quantity,
                price: it.price,
                discount: it.discount,
                warehouse: it.warehouse,
                taxes: it.taxes,
            }));
        } else {
            items = (activeTab?.cart || []).filter(it => it.dian === 1 ).map((it) => ({
                code: it.code,
                description: it.description,
                quantity: it.quantity,
                price: it.price,
                discount: it.discount,
                warehouse: it.warehouse,
                taxes: it.taxes,
            }));
        }
   


        // Crear los ítems para el pos
        const itemsPOS = (activeTab?.cart || []).map((it) => ({
            id: it.id,
            product_name: it.name,
            product_barcode: it.code,
            quantity: it.quantity,
            unit_price: it.base_price,
            tax0: Number(it.tax0 || 0),
            tax5: Number(it.tax5 || 0),
            tax19: Number(it.tax19 || 0),
            total: it.total,
            dian: it.dian,
            has_stock: it.has_stock,
            warehouse: it.warehouse
        }));

        const invoiceData = {
            ...isBuildInvoice, 
            mail: { send: selectedCustomer?.identification === "222222222222" ? false : true },
            client: selectedCustomer?.id || "36faa3ab-12cf-45b8-b144-d3c91e6731d2",
            customer: {
                identification: selectedCustomer?.identification || "222222222222",
            },
            customerName: Array.isArray(selectedCustomer?.name)
                ? selectedCustomer.name.join(" ")
                : (selectedCustomer?.name || "Consumidor Final"),
            customerCC: selectedCustomer?.identification || "222222222222",
            customerAddress: selectedCustomer?.address?.address || "Sin Dirección",
            items, 
            invoiceItem: itemsPOS, 
            subtotal: parseFloat(subtotal.toFixed(2)), 
            tax0: 0, 
            tax5: parseFloat(tax5Total.toFixed(2)), 
            tax19: parseFloat(tax19Total.toFixed(2)), 
            total: parseFloat(total.toFixed(2)),
            payments: paymentDian,
            receipt_cash: Math.max(parseFloat(receipt_cash.toFixed(2)), 0),
            receipt_davivienda: parseFloat(receipt_davivienda.toFixed(2)),
            receipt_transfer: parseFloat(receipt_transfer.toFixed(2)),
            receipt_datafono: parseFloat(receipt_datafono.toFixed(2)),
            repay: parseFloat(repay.toFixed(2)),
            total_payment: parseFloat(total_payment.toFixed(2)),
            cash_session: activeSessionId
        }

        //console.log("Factura a imprimir: ", invoiceData)
        const invoice = await POST_InvoiceSiigo(invoiceData, isDirectSiigo)
        // Guardar datos y disparar impresión
        if (invoice) {
            console.log("Factura a imprimir: ", {...invoice, invoiceItem: itemsPOS})
            setIsInvoicePrinting({...invoice, invoiceItem: itemsPOS});
            // Limpiar carrito y cliente solo de la pestaña facturada
            setTabs((prev) =>
                prev.map((t) =>
                t.id === submittedTabId ? { ...t, cart: [], client: null } : t
                )
            );

            setPaymentValues({}); // limpiar pagos
            setModeDatafono(false)
        }
        } finally {
            isSubmittingRef.current = false;
        }

    };

    // Detectar los IVAs activos antes del render
    const showIVA0 = activeTab.cart.some(it => it.tax0 === true);
    const showIVA5 = activeTab.cart.some(it => it.tax5 > 0);
    const showIVA19 = activeTab.cart.some(it => it.tax19 > 0);

    //console.log("Factura registrada en el pos", isInvoicePrinting)


    return (
        <>
            {/*================================================================
                VISTA DE REGISTRO DE PRODUCTO A LA VENTA
            ===================================================================*/}
            <div className="flex gap-6  container mx-auto max-w-7xl 2xl:max-w-[90%]">
                <div className="w-2/3 space-y-4">
                    <OpenCloseCash 
                        sp={sp} 
                        user={user} 
                        GET_SalePoint={GET_SalePoint}
                        isModeDatafono={isModeDatafono}
                        setModeDatafono={setModeDatafono}
                    />
                    {/* Pestañas de ventas */}
                    <section className="flex gap-2 w-full overflow-x-auto pb-2 items-center">
                        {tabs.map((t) => {
                            const isActive = t.id === activeTabId;
                            const isEditing = t.id === editingTabId;

                            return (
                                <div
                                    key={t.id}
                                    onClick={() => !isEditing && setActiveTabId(t.id)}
                                    className={`flex items-center gap-2 px-3 py-2 rounded-lg shrink-0 cursor-pointer transition-all border ${
                                        isActive
                                            ? "bg-foreground text-amber-100 border-amber-400/30 shadow-md"
                                            : "bg-amber-200 text-foreground hover:bg-amber-300 border-transparent"
                                    }`}
                                >
                                    {isEditing ? (
                                        <input
                                            type="text"
                                            value={editingTabName}
                                            onChange={(e) => setEditingTabName(e.target.value)}
                                            onKeyDown={(e) => {
                                                if (e.key === "Enter") {
                                                    e.preventDefault();
                                                    handleSaveTabName(t.id, e);
                                                } else if (e.key === "Escape") {
                                                    e.preventDefault();
                                                    handleCancelEditing(e);
                                                }
                                            }}
                                            onBlur={(e) => handleSaveTabName(t.id, e)}
                                            onClick={(e) => e.stopPropagation()}
                                            autoFocus
                                            className={`text-sm font-semibold px-2 py-0.5 rounded outline-none border w-28 ${
                                                isActive
                                                    ? "bg-[#6E1515] text-amber-100 border-amber-300 focus:ring-1 focus:ring-amber-300"
                                                    : "bg-white text-gray-800 border-amber-400 focus:ring-1 focus:ring-amber-500"
                                            }`}
                                        />
                                    ) : (
                                        <span
                                            className="text-sm font-semibold truncate max-w-[130px]"
                                            title={t.name}
                                        >
                                            {t.name}
                                        </span>
                                    )}

                                    <div className="flex items-center gap-1">
                                        {/* Botón 1: Editar / Guardar */}
                                        {isEditing ? (
                                            <button
                                                type="button"
                                                onMouseDown={(e) => {
                                                    e.preventDefault();
                                                    handleSaveTabName(t.id, e);
                                                }}
                                                className="p-1 rounded hover:bg-white/20 text-emerald-400 hover:text-emerald-300 transition-colors"
                                                title="Guardar nombre"
                                            >
                                                <Check size={15} />
                                            </button>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={(e) => handleStartEditing(t, e)}
                                                className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10 transition-colors opacity-70 hover:opacity-100"
                                                title="Editar nombre"
                                            >
                                                <Edit size={14} />
                                            </button>
                                        )}

                                        {/* Botón 2: Cerrar pestaña */}
                                        <button
                                            type="button"
                                            disabled={tabs.length === 1}
                                            onClick={(e) => closeTab(t.id, e)}
                                            className={`p-1 rounded transition-colors ${
                                                tabs.length === 1
                                                    ? "opacity-25 cursor-not-allowed"
                                                    : "opacity-70 hover:opacity-100 hover:bg-red-500/20 hover:text-red-500"
                                            }`}
                                            title={tabs.length === 1 ? "Mínimo una venta requerida" : "Cerrar venta"}
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                </div>
                            );
                        })}

                        {/* Botón Nueva Pestaña */}
                        <button
                            type="button"
                            onClick={addTab}
                            className="px-3 py-2 bg-green-600 hover:bg-green-700 text-white rounded-lg flex items-center gap-1 font-medium text-sm shrink-0 transition-colors shadow-sm"
                            title="Crear nueva pestaña"
                        >
                            <Plus size={16} />
                            <span>Nueva</span>
                        </button>
                    </section>
                    {/*============================================================
                    COLUMNA DE ESCANEO Y CARRITO
                    ==============================================================*/}
                    <div className="space-y-4">
                    <section className="p-4 bg-foreground text-amber-100 rounded-xl space-y-1">
                        <div className="flex items-center gap-3 mb-3">
                        <Barcode /><h3 className="text-lg font-bold">Escáner</h3>
                        </div>
                        <form>
                            <Scanner
                                value={name}
                                results={products}
                                loadingProduct={isLoadingSearch}
                                placeholder="Buscar Producto por Nombre..."
                                onChange={(value) => setName(value)}
                                searchAction={GET_ProductSiigoByName}
                                onSelect={(product) => {
                                    setBarcode(product.code)
                                    setTimeout(() => {
                                        handleScan(product.code)
                                    }, 100);
                                }}
                            />
                        </form>
                        <form onSubmit={handleScan} className="flex gap-2 items-center relative">
                            <input 
                                ref={inputScannerRef} 
                                value={barcode}  
                                disabled={loadingProduct} 
                                onChange={(e) => setBarcode(e.target.value)} 
                                className="flex-1 p-2 focus:outline-none rounded-lg bg-[#6E1515]" 
                                placeholder="Escanea o escribe código" 
                                autoFocus 
                            />
                            {loadingProduct && (
                                <div className="flex gap-2 absolute text-amber-100/50 right-2 items-center">
                                    <Loader className="animate-spin self-center" size={24}/>
                                    <p>Cargando producto...</p>
                                </div>
                            )}
                        </form>
                    </section>

                    <section className="p-4 bg-foreground text-amber-100 rounded-xl">
                        <h4 className="font-semibold mb-2 flex items-center">
                            {tabs.length !== 0 && (
                                <div className="mr-4 flex justify-between w-full">
                                    <p>
                                        Carrito de  {tabs.find((t) => t.id === activeTabId)?.name}
                                    </p>
                                    <p>
                                    Total items: {tabs.find((t) => t.id === activeTabId)?.cart.length} 
                                    </p>
                                </div>
                            )}             
                        </h4>
                        {activeTab.cart.length === 0 ? (
                        <div className="text-center py-8 text-muted-foreground">
                            <ShoppingCart className="mx-auto mb-2" />
                            <p>No hay productos</p>
                        </div>
                        ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                            <thead className="bg-amber-200 text-foreground">
                                <tr className="border-b text-nowrap">
                                <th className="text-center px-4 py-2">Producto</th>
                                <th className="text-center px-4 border-l">Cant / Peso</th>
                                <th className="text-center px-4  border-l">V.Unit</th>
                                {showIVA0 && <th className="text-center px-4 border-l">IVA 0%</th>}
                                {showIVA5 && <th className="text-center px-4  border-l">IVA 5%</th>}
                                {showIVA19 && <th className="text-center px-4  border-l">IVA 19%</th>}
                                <th className="text-center px-4  border-l">Total</th>
                                <th className="text-center px-4 border-l">Acc</th>
                                </tr>
                            </thead>
                            <tbody>
                                {activeTab.cart.map((it, idx) => (
                                <tr key={idx} className="text-nowrap">
                                    <td className="px-4">{it.name}</td>
                                    <td className="px-4 text-center py-2">{it.quantity}</td>
                                    <td className="px-4 text-center py-2">{formatDecimal(it.base_price, true)}</td>
                                    {showIVA0 && (
                                    <td className="px-4 text-center py-2">
                                        {it.tax0 ? "$ 0" : "-"}
                                    </td>
                                    )}
                                    {showIVA5 && (
                                    <td className="px-4 text-center py-2">
                                        {it.tax5 > 0 ? formatDecimal(it.tax5, true) : "-"}
                                    </td>
                                    )}
                                    {showIVA19 && (
                                    <td className="py-2 px-4 text-center">
                                        {it.tax19 > 0 ? formatDecimal(it.tax19, true) : "-"}
                                    </td>
                                    )}
                                    <td className="px-4 text-center py-2">{formatDecimal(it.total, true)}</td>
                                    <td className="px-4 flex items-center justify-center py-2"><button onClick={() => removeItem(idx)} className="text-amber-200 cursor-pointer"><Trash2 size={16} /></button></td>
                                </tr>
                                ))}
                            </tbody>
                            </table>
                        </div>
                        )}
                    </section>
                    </div>
                </div>

                {/*============================================================
                    RESUMEN DE VENTA Y FACUTRACION 
                ==============================================================*/}
                <div className="p-4 bg-foreground text-amber-100 space-y-3 flex flex-col items-center justify-center rounded-xl w-1/3">
                <div className="text-center">
                    {/*Tipo de Facuración */}
                    <p className="font-bold text-lg">{resolution?.type} - {resolution?.code} - {resolution?.name}</p>
                    {/*Centro de Costos */}
                    <p className="font-semibold">{sp?.cost_center_name}</p>
                </div>
                <hr className="border-amber-200/20 w-[90%] " />
                <h4 className="font-semibold mt-1">Resumen</h4>
                {/*Valores de la venta*/}
                <div className="text-righ w-full">
                    <div className="flex justify-between"><span>Subtotal:</span><span>{formatDecimal(subtotal, true)}</span></div>
                    {showIVA0 && (
                        <div className="flex justify-between">IVA 0%: <span>$0</span></div>
                    )}
                    {activeTab.cart.some(it => it.tax5 > 0) && (
                        <div className="flex justify-between">IVA 5%: <span>{formatDecimal(tax5Total, true)}</span></div>
                    )}
                    {activeTab.cart.some(it => it.tax19 > 0) && (
                        <div className="flex justify-between">IVA 19%: <span>{formatDecimal(tax19Total, true)}</span></div>
                    )}
                    <div className="flex justify-between font-bold"><span>Total:</span><span>{formatDecimal(total, true)}</span></div>
                </div>

                <hr className="border-amber-200/20 w-[90%] "/>

                {sp?.methods.map((m) => (
                    <section key={m.id} className="flex items-center gap-2 w-full">
                        <label className="font-semibold w-1/2 text-nowrap overflow-hidden text-ellipsis text-sm">{m.name}:</label>
                        
                        <input
                            ref={m.id === cashMethodId ? cashInputRef : m.id === transferMethodId ? transferInputRef : null}
                            type="text"
                            inputMode={m.id === cashMethodId ? "numeric" : "decimal"}
                            autoComplete="off"
                            autoCorrect="off"
                            spellCheck={false}
                            className="bg-[#6E1515] w-1/2 px-4 py-1 rounded-lg outline-none text-white"
                            value={paymentValues[m.id] || ""}
                            onChange={(e) => handlePaymentChange(m.id, e.target.value)}
                        />
                    </section>
                ))}

                <section className="flex items-center gap-2 w-full">
                    <label className="font-semibold text-sm">Devuelta:</label>
                    <input
                        readOnly
                        value={formatMoney(repay)}
                        className="w-full  rounded-lg outline-none font-semibold opacity-70"
                        name="repay"
                    />
                </section>

                <hr className="border-amber-200/20 w-[90%]" />

                <ClientSearch
                    key={activeTab.id}
                    setCustomer={(customer) => setSelectedCustomer(customer, activeTab.id)}
                    selectedCustomer={selectedCustomer}
                />

                {/* Indicador de Modo de Facturación configurado en el Punto de Venta (solo lectura) */}
                <div className="flex items-center justify-center p-2 bg-amber-500/10 rounded-lg border border-amber-500/20 my-2 w-full">
                    <span className="text-xs font-semibold flex items-center gap-1.5">
                        {isDirectSiigo ? "⚡ Modo: Directo Siigo (En vivo)" : "🕒 Modo: POS Rápido (Sincroniza cada 20 min)"}
                    </span>
                </div>

                <button onClick={() => handleConfirmPayment()} disabled={activeTab.cart.length === 0 || isLoading} className={`${(sp?.status === "closed" || isLoading || activeTab.cart.length === 0) ? "cursor-not-allowed opacity-70" : ""} mt-4 bg-amber-200 text-foreground p-2 rounded font-semibold w-full`}>
                    {isLoading ? 
                        <div className="flex justify-center items-center gap-2">
                            <Loader2 className="animate-spin mr-2 inline-block" />
                            <p>Procesando...</p>
                        </div> 
                    : 
                        <div>Confirmar Pago</div>
                    }
                </button>
                </div>
            </div>

                 
            {isInvoicePrinting && <InvoicePrinter  invoice={isInvoicePrinting} onFinish={() => setIsInvoicePrinting(null)}/> }

        </>
    )
}