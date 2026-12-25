import { useState, useCallback } from "react";

import axiosInstance from "../../api/axiosintance";
import DecodeToken from "../../api/decode";

export default function usePlan() {
    const [plan, setPlan] = useState({});

    const GET_Plan = useCallback(async () => {
        try {
            const token = DecodeToken();
            if (!token) return;

            const endpoint =
                token.rol === "admin"
                    ? `/posinnovate/admin/plan/${token.id}`
                    : `/posinnovate/admin/plan/company/${token.company}`;

            const response = await axiosInstance.get(endpoint);
            if (response?.data) {
                setPlan(response.data);
            }
        } catch (error) {
            console.error("Error al consultar el plan:", error?.message || error);
        }
    }, []);

    return { plan, GET_Plan };
}