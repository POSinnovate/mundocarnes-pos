import { Link, Outlet } from "react-router-dom";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { MailWarning } from "lucide-react";

import {AppHeader} from "./components/shared/headers"
import Sidebar from "./components/shared/sidebar";
import Modules from "./config/modules"
import useFilteredAuthorization from "./utils/useFilteredAuthorization";
import DecodeToken from "./api/decode";
import usePlan from "./hooks/admin/usePlan";
import moment from "moment-timezone";
import axiosInstance from "./api/axiosintance";
import toast from "react-hot-toast";

export default function AppLayout() {
    const filteredModules = useFilteredAuthorization(Modules, "modules") // Obtener modulos del usuario
    const token = DecodeToken()
    const {plan, GET_Plan} = usePlan()

    const [showPaymentWarning, setShowPaymentWarning] = useState(false)
    const [showSuspendedWarning, setShowSuspendedWarning] = useState(false)
    const [daysRemaining, setDaysRemaining] = useState(null)

    const headerRef = useRef()
    const navigate = useNavigate()
    const [contentHeight, setContentHeight] = useState("100vh");
    const [expanded, setExpanded] = useState(false);

    const onToggleSidebar = () => setExpanded(prev => !prev);
    useEffect(() => {
        if (!token){
            navigate("/")
        }
    }, [token])

    useEffect(() => {
        const updateHeight = () => {
            if (headerRef.current) {
            const headerHeight = headerRef.current.offsetHeight;
            setContentHeight(`calc(100vh - ${headerHeight}px)`);
            }
        };

        updateHeight();
        window.addEventListener("resize", updateHeight);
        return () => window.removeEventListener("resize", updateHeight);
    }, []);

    // Cargar el plan para TODOS los usuarios autenticados y refrescar periódicamente
    // (evita que pestañas abiertas de un día para otro pierdan el aviso de pago)
    useEffect(() => {
        if (!token) return;

        GET_Plan();

        const intervalId = setInterval(() => {
            GET_Plan();
        }, 30 * 60 * 1000);

        const handleVisibilityChange = () => {
            if (document.visibilityState === "visible") {
                GET_Plan();
            }
        };

        document.addEventListener("visibilitychange", handleVisibilityChange);
        return () => {
            clearInterval(intervalId);
            document.removeEventListener("visibilitychange", handleVisibilityChange);
        };
    }, [GET_Plan]);

    // Evaluar el estado del plan y el período de aviso
    useEffect(() => {
        if (!plan || !plan?.end_date) {
            setShowPaymentWarning(false);
            setShowSuspendedWarning(plan?.status === "suspended" || Boolean(plan?.is_suspended));
            setDaysRemaining(null);
            return;
        }

        const isSuspended = Boolean(plan?.is_suspended || plan?.status === "suspended");
        setShowSuspendedWarning(isSuspended);

        if (isSuspended) {
            setShowPaymentWarning(false);
            setDaysRemaining(0);
            return;
        }

        const todayStr = plan?.server_today || moment().tz("America/Bogota").format("YYYY-MM-DD");
        const currentDate = moment.tz(todayStr, "YYYY-MM-DD", "America/Bogota").startOf("day");
        const endDate = moment.tz(plan.end_date, "YYYY-MM-DD", "America/Bogota").startOf("day");

        if (!endDate.isValid()) {
            setShowPaymentWarning(false);
            setDaysRemaining(null);
            return;
        }

        const computedDaysRemaining =
            typeof plan?.days_remaining === "number"
                ? plan.days_remaining
                : endDate.diff(currentDate, "days");
        setDaysRemaining(computedDaysRemaining);

        if (typeof plan?.show_payment_warning === "boolean") {
            setShowPaymentWarning(plan.show_payment_warning);
            return;
        }

        const noticeDate = plan?.payment_notice && moment.tz(plan.payment_notice, "YYYY-MM-DD", "America/Bogota").isValid()
            ? moment.tz(plan.payment_notice, "YYYY-MM-DD", "America/Bogota").startOf("day")
            : endDate.clone().subtract(3, "days");

        const inNoticeWindow =
            currentDate.isSameOrAfter(noticeDate, "day") &&
            currentDate.isSameOrBefore(endDate, "day");

        setShowPaymentWarning(inNoticeWindow);
    }, [plan])
 
    return (
        <div className={`bg-amber-50  h-screen flex flex-col`}>
            <header ref={headerRef} className={`bg-foreground text-amber-100`}>
                <AppHeader modules={filteredModules}  onToggleSidebar={onToggleSidebar}/>
            </header>
           <main className="flex flex-1">
                {/* Sidebar */}
                {!showSuspendedWarning && (
                    <div
                        style={{ height: contentHeight }}
                        className={`bg-foreground text-amber-100 overflow-y-auto hidden lg:flex p-3 flex-col items-center space-y-2 min-h-full transition-all duration-300 ${
                        expanded ? "w-64" : "w-16"
                        }`}
                    >
                        <Sidebar menuItems={filteredModules} expanded={expanded} />
                    </div>
                )}
               

                {/* Contenido */}
                <div className="relative flex-1 w-full p-4 sm:p-8 bg-amber-50  space-y-6 flex flex-col items-center overflow-hidden">
                    {(showSuspendedWarning || plan?.status === 'suspended') && (
                        <section className="bg-red-50 w-full px-4 py-3 border rounded-lg flex items-center justify-between gap-4 border-red-200">
                            <p className="text-red-700 flex gap-2 items-center">
                                <MailWarning />
                                <span>
                                    <span className="font-bold">Cuenta suspendida</span> por suscripción vencida.{" "}
                                    {token?.rol === "admin"
                                        ? "Renueva para continuar usando los servicios."
                                        : "Comunícate con el administrador para renovar la suscripción."}
                                </span>
                            </p>
                            {token?.rol === "admin" && (
                                <Link to={"/payment-method"} className="hover:underline text-red-700 font-semibold whitespace-nowrap">
                                    Renovar suscripción
                                </Link>
                            )}
                        </section>
                    )}

                    {!showSuspendedWarning && plan?.status !== 'suspended' && showPaymentWarning && (
                        <section className="bg-amber-200 w-full px-4 py-2 border rounded-lg flex items-center justify-between gap-4 border-amber-300">
                            <p className="text-amber-800 flex gap-2 items-center">
                                <MailWarning />
                                <span>
                                    Tu suscripción está por vencer:{" "}
                                    <span className="font-bold">
                                        {daysRemaining === 0
                                            ? "vence hoy"
                                            : daysRemaining === 1
                                                ? "queda 1 día"
                                                : `quedan ${daysRemaining} días`}
                                    </span>
                                    .{token?.rol !== "admin" && " Por favor avisa al administrador para realizar el pago."}
                                </span>
                            </p>
                            {token?.rol === "admin" && (
                                <Link to={"/payment-method"} className="hover:underline text-amber-800 font-semibold whitespace-nowrap">
                                    Ir al método de pago
                                </Link>
                            )}
                        </section>
                    )}
                    <Outlet />
                </div>
            </main>
        </div>
    )

}