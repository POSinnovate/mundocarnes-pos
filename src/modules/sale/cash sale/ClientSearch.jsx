import { Search } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "react-hot-toast";

import useCustomerSiigo from "../../../hooks/siigo/useCustomer";

const LOCAL_DEFAULT_CUSTOMER = {
  id: "36faa3ab-12cf-45b8-b144-d3c91e6731d2",
  identification: "222222222222",
  name: ["Consumidor", "Final"],
  address: {
    address: "Sin Dirección",
  },
};


let cachedDefaultCustomer = null;

const formatClientName = (name) =>
  Array.isArray(name) ? name.join(" ") : name || "Consumidor Final";


export default function ClientSearch({ setCustomer, selectedCustomer }) {
  const { GET_CustomerSiigoByIdentification } = useCustomerSiigo();

  const [searchTerm, setSearchTerm] = useState(selectedCustomer?.identification || "");
  const [customerList, setCustomerList] = useState([]);
  const [isSelectedClient, setSelectedClient] = useState(selectedCustomer || null);

  const CONSUMIDOR_FINAL_DOCUMENT = "222222222222";

  // Extraer solo los datos necesarios del cliente para el POS y Siigo
  const mapCustomer = (client) => ({
    id: client?.id || "36faa3ab-12cf-45b8-b144-d3c91e6731d2",
    identification: client?.identification || "222222222222",
    name: client?.name || ["Consumidor", "Final"],
    address: {
      address: client?.address?.address || "Sin Dirección",
    },
  });

  const loadDefaultCustomer = async (isCancelled = () => false) => {
    if (cachedDefaultCustomer) {
      if (isCancelled()) return;
      setCustomer(cachedDefaultCustomer);
      setSelectedClient(cachedDefaultCustomer);
      setSearchTerm(cachedDefaultCustomer.identification || CONSUMIDOR_FINAL_DOCUMENT);
      return;
    }

    try {
      const result = await GET_CustomerSiigoByIdentification(CONSUMIDOR_FINAL_DOCUMENT);
      if (isCancelled()) return;

      if (result && result.length > 0) {
        const cf = mapCustomer(result[0]);
        cachedDefaultCustomer = cf;
        setCustomer(cf);
        setSelectedClient(cf);
        setSearchTerm(cf.identification || CONSUMIDOR_FINAL_DOCUMENT);
      } else {
        throw new Error("No encontrado en Siigo");
      }
    } catch (error) {
      if (isCancelled()) return;
      console.warn("Siigo no disponible, usando cliente local");

      setCustomer(LOCAL_DEFAULT_CUSTOMER);
      setSelectedClient(LOCAL_DEFAULT_CUSTOMER);
      setSearchTerm(CONSUMIDOR_FINAL_DOCUMENT);

      toast("Modo contingencia activado", { icon: "⚠️" });
    }
  };


  useEffect(() => {
    let cancelled = false;

    if (!selectedCustomer) {
      loadDefaultCustomer(() => cancelled);
    } else {
      setSelectedClient(selectedCustomer);
      setSearchTerm(selectedCustomer.identification || "");
      setCustomerList([]);
    }

    return () => {
      cancelled = true;
    };
  }, [selectedCustomer]);





  // Búsqueda manual con Enter
  const handleSearch = async () => {
    if (!searchTerm.trim()) return;

    try {
      const result = await GET_CustomerSiigoByIdentification(searchTerm.trim());

      if (!result || result.length === 0) {
        toast.error("Cliente no registrado en Siigo");
        await loadDefaultCustomer();
        setCustomerList([]);
        return;
      }

      setCustomerList(result);

    } catch (error) {
      console.warn("Error consultando Siigo");

      toast.error("Error conectando con Siigo");
      await loadDefaultCustomer();
      setCustomerList([]);
    }
  };


  // Seleccionar cliente
  const handleSelectClient = (client) => {
    setCustomer(mapCustomer(client));
    setSelectedClient(client);
    setSearchTerm(client.identification);
    setCustomerList([]); // Ocultar lista
  };

  return (
    <div className="space-y-2 relative w-full ">
      <label className="block text-sm">Buscar cliente por documento</label>

      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value);
              setSelectedClient(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleSearch();
            }}
            className="w-full p-2 rounded bg-[#6E1515] placeholder-amber-100 outline-none"
            placeholder="Documento"
          />
          <Search className="absolute right-2 top-2.5 text-gray-300 w-4 h-4" />
        </div>
      </div>

      {/* Lista de sugerencias */}
      {customerList.length > 0 && !isSelectedClient && (
        <ul className="absolute z-10 w-full bg-[#3a0f0f] border border-[#6E1515] rounded shadow-lg max-h-48 overflow-y-auto">
          {customerList.map((client) => (
            <li
              key={client.id}
              onClick={() => handleSelectClient(client)}
              className="p-2 cursor-pointer hover:bg-[#8B1E1E] text-white"
            >
              <div className="font-semibold">{formatClientName(client.name)}</div>
              <div className="text-sm text-gray-300">CC: {client.identification}</div>
              <div className="text-xs text-gray-400">{client.address?.address}</div>
            </li>
          ))}
        </ul>
      )}

      {/* Cliente seleccionado */}
      {isSelectedClient && (
        <div className="p-3 mt-2 bg-[#6E1515] rounded text-white text-sm space-y-1">
          <div>
            <span className="font-semibold">Cliente:</span>{" "}
            {formatClientName(isSelectedClient.name)}
          </div>
          <div>
            <span className="font-semibold">Dirección:</span>{" "}
            {isSelectedClient.address?.address || "N/A"}
          </div>
        </div>
      )}
    </div>
  );
}
