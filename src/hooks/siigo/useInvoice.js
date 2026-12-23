import { useRef, useState } from "react";
import toast from "react-hot-toast";

import axiosInstance from "../../api/axiosintance";
import DecodeToken from "../../api/decode";

export default function useInvoiceSiigo() {
  const [isLoading, setLoading] = useState(false);
  const isSubmittingRef = useRef(false);

  /**
   * Facturar venta:
   * @param {object} invoice Datos de la venta
   * @param {boolean} isDirect true = Facturación directa con Siigo en vivo, false = Facturación POS con sincronización cada 30 min
   */
  const POST_InvoiceSiigo = async (invoice, isDirect = true) => {
    if (isSubmittingRef.current) {
      return;
    }
    isSubmittingRef.current = true;
    setLoading(true);

    const token = DecodeToken();
    if (!token) {
      setLoading(false);
      isSubmittingRef.current = false;
      return;
    }
    const company = token.company;
    const idempotency_key =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    // Datos base (los que se envían a Siigo o al POS)
    const baseData = { ...invoice, company, seller: token.id, idempotency_key };

    try {
      if (isDirect) {
        // =================================================================
        // MODO 1: FACTURACIÓN DIRECTA CON SIIGO (Mismo método tradicional)
        // =================================================================
        let code = null;
        let client = "36faa3ab-12cf-45b8-b144-d3c91e6731d2";
        let cufe = null;

        if (baseData.items.length > 0) {
          // 1) Crear factura en Siigo
          const resSiigo = await axiosInstance.post(`/posinnovate/sale/invoice`, baseData);
          toast.success(resSiigo.message || "Factura creada en Siigo");

          const siigoInvoice = resSiigo.data ?? {};
          console.log("Factura devuelta por Siigo:", siigoInvoice);

          code = siigoInvoice?.name ?? "Pendiente...";
          client = siigoInvoice?.customer?.id ?? "36faa3ab-12cf-45b8-b144-d3c91e6731d2";
          cufe = siigoInvoice?.stamp?.cufe ?? "Pendiente...";

          // 2) Intentar buscar CUFE (sin romper el flujo)
          if (cufe === "Pendiente...") {
            try {
              await new Promise(r => setTimeout(r, 3000));
              const invoiceWithCufe = await axiosInstance.get(
                `/posinnovate/sale/invoice/by/${code}/${company}`
              );
              cufe = invoiceWithCufe?.data?.stamp?.cufe ?? "Documento en proceso de validación DIAN...";
            } catch (error) {
              console.warn("No se pudo obtener el CUFE todavía:", error.message);
              cufe = "Documento en proceso de validación DIAN...";
            }
          }
        } else {
          const numero = Math.floor(1000 + Math.random() * 9000);
          code = `FV-POS-${numero}`;
          cufe = "......";
        }

        const payloadPOS = { ...baseData, code, client, cufe, sync_mode: "direct" };
        console.log("Guardando en POS (Directo):", payloadPOS);

        // 3) Guardar en base local del POS
        const resPOS = await axiosInstance.post(`/posinnovate/sale/invoice/pos`, payloadPOS);
        toast.success(resPOS?.message || "Venta guardada en POS");

        return resPOS?.data;

      } else {
        // =================================================================
        // MODO 2: FACTURACIÓN POS CON SINCRONIZACIÓN EN SEGUNDO PLANO
        // =================================================================
        const client = baseData?.client || baseData?.customer?.id || "36faa3ab-12cf-45b8-b144-d3c91e6731d2";
        const payloadPOS = {
          ...baseData,
          code: "auto",
          client,
          cufe: "Pendiente...",
          sync_mode: "async"
        };
        console.log("Guardando en POS (Asíncrono 30 min):", payloadPOS);

        // Guardar directamente en base local sin esperar a Siigo
        const resPOS = await axiosInstance.post(`/posinnovate/sale/invoice/pos`, payloadPOS);
        toast.success("Venta guardada en POS. Se sincronizará con Siigo automáticamente cada 30 min.");

        return resPOS?.data;
      }
    } catch (error) {
      console.error("Error al facturar:", error);
      const errorMsg = error?.message || error?.response?.data?.message || "Error al procesar la factura";
      toast.error(errorMsg, { duration: 15000 });
    } finally {
      setLoading(false);
      isSubmittingRef.current = false;
    }
  };

  const PUT_InvoicePOS = async (invoiceId, updates) => {
    setLoading(true);
    try {
      const token = DecodeToken();
      if (!token) return null;

      const payload = { ...updates, company: token.company };
      const res = await axiosInstance.put(`/posinnovate/sale/invoice/pos/${invoiceId}`, payload);
      toast.success(res?.message || "Factura actualizada correctamente");
      return res?.data;
    } catch (error) {
      const errorMsg =
        error?.message || error?.response?.data?.message || "Error al actualizar la factura";
      toast.error(errorMsg);
      return null;
    } finally {
      setLoading(false);
    }
  };

  return { isLoading, POST_InvoiceSiigo, PUT_InvoicePOS };
}
