"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";

//Esquema de validación para el formulario de reserva
//servicioID llega como string desde el select y se convierte a número 

const EsquemaReserva = z.object({
    nombre: z.string().min(1, "El nombre es obligatorio. "),
    correo: z.string().email("El correo no es válido"),
    fecha: z.string().min(1, "La fecha es obligatoria. "),
    servicioId: z.coerce.number({message: "Debe seleccionar un seervicio. "}),
});

//Crea una reserva asociada a un servicio existente
//Lafecha se convierte a objeto Date 
export async function crearReserva(_estadoPrevio: any, formData:FormData){
    const campos = EsquemaReserva.safeParse({
        nombre: formData.get("nombre"),
        correo: formData.get("correo"),
        fecha: formData.get("fecha"),
        servicioId: formData.get("servicioId"),
    });

    //Si la validación falla, se retorna el objeto de errores al componente 
    if(!campos.success){
        return{
            errores: campos.error.flatten().fieldErrors,
            mensaje: "Error de validación.",
        };
    }

    /**
     * 1) Validación de disponibilidad
     * Antes de crearla verifica que no exista otra reserva para el mismo servicio en el mismo horario 
     * considera la duración del servicio para determinar si existe conflicto
     */


    //validación de fecha
    const fechaReserva = new Date(campos.data.fecha);
    if(Number.isNaN(fechaReserva.getTime())){
        return{
            errores: {fecha: ["La fecha no es válida. "]},
            mensaje: "Error de validación. "
        };
    }

    //Se obtiene el servicio
    const servicio = await prisma.servicio.findUnique({
        where: {id: campos.data.servicioId},
        select: {duracion: true},
    });

    //Si no existe el servicio marca como error
    if(!servicio){
        return{
            errores : {servicioId: ["El servicio seleccionado no existe. "]},
            mensaje : "Error de validación. ",
        };
    }

    //Inicio de la nueva reserva
    const inicioNueva = fechaReserva;

    //Fin de la nueva reserva según la duración del servicio 
    const finNueva = new Date(inicioNueva.getTime() - servicio.duracion * 60 * 1000);

    //Solo se buscan reservas del mismo servicio en una ventana cercana 
    const ventanaInicio = new Date (inicioNueva.getTime() + servicio.duracion * 60 * 1000);
    const candidatas = await prisma.reserva.findMany({
         where: {
            servicioId: campos.data.servicioId,
            fecha: {
                gte: ventanaInicio,
                lt: finNueva,
            },
         },
         select: {fecha: true}
    });

    //Verifica si no existe conflicto de horarios con una reserva que ya existe 
    const existeConflicto = candidatas.some((reserva) =>{
        const inicioExistente = new Date(reserva.fecha);
        const finExistente = new Date (
            inicioExistente.getTime() + servicio.duracion * 60 * 1000
        );
        return inicioNueva < finExistente && inicioExistente < finNueva;
    });

    if (existeConflicto){
        return {
            errores : {
                fecha : ["Este horario se encuentra ocupado. Selecciona un hoario disponible"],
            },
            mensaje : "Conflicto de horario."
        };
    }

    //Crea la reserva, si no existe un conflicto en los hoarios
    await prisma.reserva.create({
        data:{
            nombre:campos.data.nombre,
            correo: campos.data.correo,
            fecha: new Date (campos.data.fecha),
            servicioId: campos.data.servicioId,
        },
    });

    revalidatePath("/reservas");
    redirect("/reservas");
}

//Elimina una reserva por ID
//Retorna un objeto de resultado para que el componente pueda mostrar un error si falla 
export async function eliminarReserva(id: number){
    try{
        await prisma.reserva.delete({where: { id }});
        revalidatePath("/reservas");
        return{ exito:  true };
    }catch{
        return { exito: false, mensaje: "No se pudo eliminar la reserva. "}
    }   
}

/**
 * 2) Cancelación de reservas 
 * En lugar de eliminar la reserva, actualiza su estado a "cancelada"
 */

export async function cancelarReserva(id: number){
    try{
        await prisma.reserva.update({
            where: { id },
            data: { estado: "cancelada"},
        });
        revalidatePath("/reservas");
        return {exito : true};
    }catch{
        return { exito: false, mensaje: "No se pudo cancelar la reserva." };
    }
}

/**
 * 4) Confrimación de reservas 
 * Permite cambiar el estado de una reserva de "pendiente" a "confirmada"
 */
export async function confirmarReserva(id: number) {
    try {
        await prisma.reserva.update({
            where: { id },
            data: { estado: "confirmada" },
        });
        revalidatePath("/reservas");
        return { exito: true };
    } catch {
        return { exito: false, mensaje: "No se pudo confirmar la reserva." };
    }
}

