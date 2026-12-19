import {
  AsientoSchema,
  AsientosSchema,
  LineaDeTiempoSchema,
  PendienteSchema,
  PendientesSchema,
  VisitaSchema,
  VisitasSchema,
  type Rol,
} from "@asociados/shared";
import { describe, expect, it } from "vitest";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const PDF = Buffer.from("%PDF-1.4\n% comprobante\n");

const multipart = (bytes: Buffer) => {
  const limite = "----limite";
  const cuerpo = Buffer.concat([
    Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="archivo"; filename="foto.png"\r\nContent-Type: image/png\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { cuerpo, tipo: `multipart/form-data; boundary=${limite}` };
};

async function preparar() {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar("arquitectura");
  const pedir = (
    method: "GET" | "POST" | "PUT" | "DELETE",
    url: string,
    payload?: Record<string, unknown>,
    cabeceras = sesion.cabeceras,
  ) => prueba.app.inject({ method, url, headers: cabeceras, ...(payload ? { payload } : {}) });
  const cliente = await pedir("POST", "/api/panel/contactos", {
    tipo: "cliente",
    nombre: "Cliente de prueba",
    telefono: null,
    email: null,
    cuit: null,
    notas: null,
  });
  const proyecto = await pedir("POST", "/api/panel/proyectos", {
    nombre: "Casa de prueba",
    cliente_id: cliente.json().id,
    ubicacion: { tipo: "direccion", direccion: "Calle Falsa 123", localidad: "Gualeguaychú" },
    tipo_obra: "vivienda",
    superficie_m2: null,
    estado: "activo",
    honorario_total: null,
    notas: null,
  });
  const subir = async (bytes: Buffer) => {
    const { cuerpo, tipo } = multipart(bytes);
    const res = await prueba.app.inject({
      method: "POST",
      url: "/api/panel/archivos/obra",
      headers: { ...sesion.cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
    return res.json().archivo as string;
  };
  return { ...prueba, pedir, subir, proyectoId: proyecto.json().id as number };
}

const visita = (extra: Record<string, unknown> = {}) => ({
  fecha: HOY,
  observaciones: "Se terminó la platea. Falta curado.",
  ubicacion: { lat: -33.0131, lon: -58.5727, precision_m: 8 },
  fotos: [],
  visible_cliente: true,
  ...extra,
});

describe("seguimiento de obra: permisos", () => {
  it("solo administración y arquitectura; sin sesión, 401", async () => {
    const { app, ingresar, pedir, proyectoId } = await preparar();
    const urls = ["visitas", "libro-de-obra", "pendientes"].map(
      (u) => `/api/panel/proyectos/${proyectoId}/${u}`,
    );
    for (const url of urls) {
      expect((await app.inject({ url })).statusCode).toBe(401);
      for (const rol of ["ventas", "cliente"] as Rol[]) {
        const { cabeceras } = await ingresar(rol);
        expect((await pedir("GET", url, undefined, cabeceras)).statusCode, `${rol} ${url}`).toBe(403);
      }
      expect((await pedir("GET", url)).statusCode).toBe(200);
    }
    expect((await pedir("GET", "/api/panel/proyectos/9999/visitas")).statusCode).toBe(404);
  });
});

describe("visitas de obra", () => {
  it("registra una visita con fotos y ubicación, la edita y aparece en la línea de tiempo", async () => {
    const { pedir, subir, proyectoId } = await preparar();
    const foto = await subir(PNG);
    const res = await pedir(
      "POST",
      `/api/panel/proyectos/${proyectoId}/visitas`,
      visita({ fotos: [{ archivo: foto, nota: "Platea" }] }),
    );
    expect(res.statusCode).toBe(201);
    const v = VisitaSchema.parse(res.json());
    expect(v).toMatchObject({ revision: 1, cargada_por: "Persona arquitectura", fotos: [{ archivo: foto }] });

    const editada = await pedir("PUT", `/api/panel/visitas/${v.id}`, {
      revision: 1,
      visita: visita({ observaciones: "Platea curada", fotos: [{ archivo: foto, nota: null }] }),
    });
    expect(editada.statusCode).toBe(200);
    expect(
      (await pedir("PUT", `/api/panel/visitas/${v.id}`, { revision: 1, visita: visita() })).statusCode,
    ).toBe(409);

    const lista = VisitasSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/visitas`)).json(),
    );
    expect(lista.map((x) => x.observaciones)).toEqual(["Platea curada"]);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    expect(linea).toContainEqual(
      expect.objectContaining({ tipo: "visita", titulo: "Visita de obra (1 foto)", fecha: HOY }),
    );

    expect((await pedir("DELETE", `/api/panel/visitas/${v.id}`)).statusCode).toBe(204);
    expect((await pedir("GET", `/api/panel/visitas/${v.id}`)).statusCode).toBe(404);
  });

  it("rechaza fechas futuras, fotos que no se subieron y PDF como foto", async () => {
    const { pedir, subir, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/visitas`;
    expect((await pedir("POST", url, visita({ fecha: "2099-01-01" }))).statusCode).toBe(422);
    const inexistente = { archivo: "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.jpg", nota: null };
    expect((await pedir("POST", url, visita({ fotos: [inexistente] }))).statusCode).toBe(422);
    const pdf = await subir(PDF);
    expect((await pedir("POST", url, visita({ fotos: [{ archivo: pdf, nota: null }] }))).statusCode).toBe(
      400,
    );
    expect((await pedir("POST", url, visita({ observaciones: "  " }))).statusCode).toBe(400);
    expect(
      (await pedir("POST", url, visita({ ubicacion: { lat: 200, lon: 0, precision_m: 1 } }))).statusCode,
    ).toBe(400);
  });
});

describe("libro de obra", () => {
  it("numera órdenes de servicio y notas de pedido por separado, anula y emite el PDF", async () => {
    const { pedir, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/libro-de-obra`;
    const emitir = (tipo: string, asunto: string) =>
      pedir("POST", url, { tipo, fecha: HOY, asunto, texto: `Texto de ${asunto}` });

    const os1 = AsientoSchema.parse((await emitir("orden_servicio", "Replanteo")).json());
    const os2 = AsientoSchema.parse((await emitir("orden_servicio", "Encofrado")).json());
    const np1 = AsientoSchema.parse((await emitir("nota_pedido", "Planos de detalle")).json());
    expect([os1.numero, os2.numero, np1.numero]).toEqual([1, 2, 1]);

    const anulado = await pedir("POST", `/api/panel/asientos/${os2.id}/anular`, { motivo: "Duplicada" });
    expect(anulado.statusCode).toBe(200);
    expect(AsientoSchema.parse(anulado.json()).anulacion).toMatchObject({ motivo: "Duplicada" });
    expect(
      (await pedir("POST", `/api/panel/asientos/${os2.id}/anular`, { motivo: "Otra vez" })).statusCode,
    ).toBe(422);
    expect((await pedir("POST", `/api/panel/asientos/${os1.id}/anular`, { motivo: "" })).statusCode).toBe(
      400,
    );

    // Una anulada conserva su número: la siguiente es la 3.
    expect(AsientoSchema.parse((await emitir("orden_servicio", "Losa")).json()).numero).toBe(3);
    const libro = AsientosSchema.parse((await pedir("GET", url)).json());
    expect(libro.map((a) => `${a.tipo}:${a.numero}`)).toEqual([
      "nota_pedido:1",
      "orden_servicio:1",
      "orden_servicio:2",
      "orden_servicio:3",
    ]);

    const pdf = await pedir("GET", `${url}/pdf`);
    expect(pdf.statusCode).toBe(200);
    expect(pdf.headers["content-type"]).toBe("application/pdf");
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    const titulos = linea.filter((e) => e.tipo === "libro_obra").map((e) => e.titulo);
    expect(titulos).toEqual(
      expect.arrayContaining(["OS 1: Replanteo", "NP 1: Planos de detalle", "OS 2 anulada"]),
    );
  });
});

describe("pendientes", () => {
  it("crea, marca hecho, edita con revisión y ordena abiertos primero", async () => {
    const { pedir, proyectoId } = await preparar();
    const url = `/api/panel/proyectos/${proyectoId}/pendientes`;
    const crear = (texto: string, vence_el: string | null) =>
      pedir("POST", url, { texto, responsable: "", vence_el });
    const atrasado = PendienteSchema.parse((await crear("Pedir medidor", "2026-12-01")).json());
    expect(atrasado).toMatchObject({ atrasado: true, responsable: null, hecho: null });
    const sinFecha = PendienteSchema.parse((await crear("Elegir cerámicos", null)).json());
    const proximo = PendienteSchema.parse((await crear("Comprar aberturas", "2026-12-30")).json());

    const hecho = await pedir("POST", `/api/panel/pendientes/${atrasado.id}/hecho`, {
      revision: 1,
      hecho: true,
    });
    expect(PendienteSchema.parse(hecho.json())).toMatchObject({
      revision: 2,
      atrasado: false,
      hecho: { el: HOY, por: "Persona arquitectura" },
    });
    expect(
      (
        await pedir("PUT", `/api/panel/pendientes/${proximo.id}`, {
          revision: 9,
          texto: "x",
          responsable: null,
          vence_el: null,
        })
      ).statusCode,
    ).toBe(409);

    const lista = PendientesSchema.parse((await pedir("GET", url)).json());
    expect(lista.map((p) => p.id)).toEqual([proximo.id, sinFecha.id, atrasado.id]);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    expect(linea).toContainEqual(
      expect.objectContaining({ tipo: "pendiente", titulo: "Resuelto: Pedir medidor", fecha: HOY }),
    );
    expect(linea).toContainEqual(
      expect.objectContaining({ tipo: "pendiente", titulo: "Pendiente: Comprar aberturas", futuro: true }),
    );

    expect((await pedir("DELETE", `/api/panel/pendientes/${sinFecha.id}`)).statusCode).toBe(204);
    expect(PendientesSchema.parse((await pedir("GET", url)).json())).toHaveLength(2);
  });
});
