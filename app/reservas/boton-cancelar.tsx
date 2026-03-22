
/**
 * 2) Cancelación de reservas
 * Server Function client llama cancelarReserva
 * En lugar de relizar la accion de elimiar la reserva, cambia su estado a "cancelada"
 */

"use client";

import { cancelarReserva } from "@/app/actions/reservas";
import { useState } from "react";

export function BotonCancelarReserva({ id } : { id:number}){
    const [error, setError] = useState <string | null> (null);

    async function manejarClick() {
        const resultado = await cancelarReserva(id);

        if (!resultado.exito) {
            setError(resultado.mensaje ?? "Error desconocido.");
        }
    }

    return(
        <div className="text-right">
            <button
                onClick={manejarClick}
                className="text-sm text-yellow-600 hover:text-yellow-800 transition-colors"
            >
                Cancelar
            </button>
            {error && <p className="text-xs text-red-400 mt-1">{error}</p>}
        </div>
    );
}

