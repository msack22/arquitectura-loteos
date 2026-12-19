import {
  LineaDeTiempoSchema,
  PlanoSchema,
  PlanosSchema,
  PlantillasTramiteSchema,
  TramiteSchema,
  TramitesResumenSchema,
  type Rol,
} from "@asociados/shared";
import { describe, expect, it } from "vitest";
import {
  cargarObraEjemplo,
  cargarPresupuestoEjemplo,
  cargarProyectoEjemplo,
  cargarTramitesYPlanosEjemplo,
} from "../src/datosEjemplo.ts";
import { crearAppDePrueba, HOY } from "./ayudas.ts";

const PDF = Buffer.from("%PDF-1.4\n% plano de prueba\n");
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);

const multipart = (bytes: Buffer) => {
  const limite = "----limite";
  const cuerpo = Buffer.concat([
    Buffer.from(
      `--${limite}\r\nContent-Disposition: form-data; name="archivo"; filename="plano.pdf"\r\nContent-Type: application/pdf\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${limite}--\r\n`),
  ]);
  return { cuerpo, tipo: `multipart/form-data; boundary=${limite}` };
};

async function preparar() {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar("arquitectura");
  const pedir = (method: "GET" | "POST" | "PUT" | "DELETE", url: string, payload?: Record<string, unknown>) =>
    prueba.app.inject({ method, url, headers: sesion.cabeceras, ...(payload ? { payload } : {}) });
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
  const subirPlano = (bytes: Buffer, cabeceras = sesion.cabeceras) => {
    const { cuerpo, tipo } = multipart(bytes);
    return prueba.app.inject({
      method: "POST",
      url: "/api/panel/archivos/planos",
      headers: { ...cabeceras, "content-type": tipo },
      payload: cuerpo,
    });
  };
  return { ...prueba, pedir, subirPlano, proyectoId: proyecto.json().id as number };
}

describe("trámites y planos: permisos", () => {
  it("solo administración y arquitectura; sin sesión, 401", async () => {
    const { app, ingresar, pedir, proyectoId, subirPlano } = await preparar();
    const urls = [
      "/api/panel/vencimientos",
      "/api/panel/plantillas-tramite",
      `/api/panel/proyectos/${proyectoId}/tramites`,
      `/api/panel/proyectos/${proyectoId}/planos`,
    ];
    for (const url of urls) {
      expect((await pedir("GET", url)).statusCode).toBe(200);
      expect((await app.inject({ url })).statusCode).toBe(401);
      for (const rol of ["ventas", "cliente"] as Rol[]) {
        const { cookie } = await ingresar(rol);
        expect((await app.inject({ url, headers: { cookie } })).statusCode).toBe(403);
      }
    }
    const ventas = await ingresar("ventas");
    expect((await subirPlano(PDF, ventas.cabeceras)).statusCode).toBe(403);
    expect((await pedir("GET", "/api/panel/proyectos/999/tramites")).statusCode).toBe(404);
    expect((await pedir("GET", "/api/panel/tramites/999")).statusCode).toBe(404);
    expect((await pedir("GET", "/api/panel/planos/999")).statusCode).toBe(404);
    await app.close();
  });
});

describe("trámites", () => {
  it("plantillas: se cargan las de Gualeguaychú una sola vez y se editan con revisión", async () => {
    const { app, pedir } = await preparar();
    const cargadas = await pedir("POST", "/api/panel/plantillas-tramite/iniciales");
    expect(cargadas.statusCode).toBe(201);
    const lista = PlantillasTramiteSchema.parse(cargadas.json());
    expect(lista.length).toBe(8);
    expect((await pedir("POST", "/api/panel/plantillas-tramite/iniciales")).statusCode).toBe(409);

    const { id, revision, ...datos } = lista[0]!;
    const editada = await pedir("PUT", `/api/panel/plantillas-tramite/${id}`, {
      ...datos,
      revision,
      requisitos: [...datos.requisitos, "Nota de pedido firmada"],
    });
    expect(editada.statusCode).toBe(200);
    expect(editada.json().revision).toBe(revision + 1);
    // Con la revisión vieja: 409.
    expect(
      (await pedir("PUT", `/api/panel/plantillas-tramite/${id}`, { ...datos, revision })).statusCode,
    ).toBe(409);
    const nueva = await pedir("POST", "/api/panel/plantillas-tramite", {
      municipio: "Concepción del Uruguay",
      nombre: "Permiso de obra",
      ente: "Municipalidad",
      descripcion: "",
      requisitos: [],
      vigencia_dias: 180,
      activa: true,
    });
    expect(nueva.statusCode).toBe(201);
    expect(nueva.json().descripcion).toBeNull();
    await app.close();
  });

  it("flujo: desde plantilla, presentado con vencimiento, aviso, documentos y línea de tiempo", async () => {
    const { app, pedir, proyectoId } = await preparar();
    const plantillas = PlantillasTramiteSchema.parse(
      (await pedir("POST", "/api/panel/plantillas-tramite/iniciales")).json(),
    );
    const permiso = plantillas.find((p) => p.nombre === "Legajo a construir y permiso de obra")!;
    const creado = await pedir("POST", `/api/panel/proyectos/${proyectoId}/tramites`, {
      plantilla_id: permiso.id,
    });
    expect(creado.statusCode).toBe(201);
    let t = TramiteSchema.parse(creado.json());
    expect(t).toMatchObject({ estado: "pendiente", requisitos_total: 6, requisitos_listos: 0, aviso: null });

    // Los cambios de estado no aceptan saltos ni fechas futuras.
    const estado = (estado: string, fecha: string, revision = t.revision, nota: string | null = null) =>
      pedir("POST", `/api/panel/tramites/${t.id}/estado`, { revision, estado, fecha, nota });
    expect((await estado("aprobado", HOY)).statusCode).toBe(409);
    expect((await estado("presentado", "2026-12-17")).statusCode).toBe(422);
    t = TramiteSchema.parse((await estado("presentado", "2026-12-10")).json());

    const guardado = await pedir("PUT", `/api/panel/tramites/${t.id}`, {
      revision: t.revision,
      expediente: "EXP-77/2026",
      vence_el: "2026-12-26",
      tasa: { moneda: "ARS", monto: 120000 },
      tasa_pagada_el: "2026-12-11",
      requisitos: t.requisitos.map((r, i) => ({ ...r, listo: i < 2 })),
      documentos: ["0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf"],
      nota: "",
    });
    expect(guardado.statusCode).toBe(200);
    t = TramiteSchema.parse(guardado.json());
    expect(t).toMatchObject({
      aviso: "por_vencer",
      requisitos_listos: 2,
      nota: null,
      expediente: "EXP-77/2026",
    });
    // Con la revisión vieja: 409.
    expect((await estado("observado", HOY, t.revision - 1)).statusCode).toBe(409);
    // Un documento que no es un nombre del sistema: 400.
    expect(
      (
        await pedir("PUT", `/api/panel/tramites/${t.id}`, {
          revision: t.revision,
          expediente: null,
          vence_el: null,
          tasa: null,
          tasa_pagada_el: null,
          requisitos: [],
          documentos: ["../../.env"],
          nota: null,
        })
      ).statusCode,
    ).toBe(400);

    const avisos = TramitesResumenSchema.parse((await pedir("GET", "/api/panel/vencimientos")).json());
    expect(avisos.map((a) => [a.id, a.aviso, a.proyecto.nombre])).toEqual([
      [t.id, "por_vencer", "Casa de prueba"],
    ]);

    t = TramiteSchema.parse((await estado("observado", HOY, t.revision, "Falta la planilla")).json());
    t = TramiteSchema.parse((await estado("presentado", HOY)).json());
    t = TramiteSchema.parse((await estado("aprobado", HOY)).json());
    expect(t).toMatchObject({ resuelto_el: HOY, aviso: null });
    expect((await pedir("GET", "/api/panel/vencimientos")).json()).toEqual([]);

    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    const delTramite = linea.filter((e) => e.tipo === "tramite").map((e) => e.titulo);
    expect(delTramite).toEqual([
      "Legajo a construir y permiso de obra: presentado",
      "Legajo a construir y permiso de obra: observado",
      "Legajo a construir y permiso de obra: presentado",
      "Legajo a construir y permiso de obra: aprobado",
    ]);
    // Con movimientos no se borra.
    expect((await pedir("DELETE", `/api/panel/tramites/${t.id}`)).statusCode).toBe(409);
    await app.close();
  });

  it("uno a mano, sin movimientos, se borra", async () => {
    const { app, pedir, proyectoId } = await preparar();
    const t = await pedir("POST", `/api/panel/proyectos/${proyectoId}/tramites`, {
      municipio: "Gualeguaychú",
      nombre: "Conexión de agua",
      ente: "Obras Sanitarias",
    });
    expect(t.statusCode).toBe(201);
    expect((await pedir("DELETE", `/api/panel/tramites/${t.json().id}`)).statusCode).toBe(204);
    expect((await pedir("GET", `/api/panel/proyectos/${proyectoId}/tramites`)).json()).toEqual([]);
    expect(
      (await pedir("POST", `/api/panel/proyectos/${proyectoId}/tramites`, { plantilla_id: 999 })).statusCode,
    ).toBe(404);
    await app.close();
  });
});

describe("planos", () => {
  it("solo PDF; uno grande (hasta 40 MB) entra; se ve con sesión y nunca por la ruta pública", async () => {
    const { app, subirPlano, pedir, almacenamiento } = await preparar();
    expect((await subirPlano(PNG)).statusCode).toBe(415);
    const grande = Buffer.concat([PDF, Buffer.alloc(12 * 1024 * 1024, 32)]);
    const r = await subirPlano(grande);
    expect(r.statusCode).toBe(201);
    const { archivo, url } = r.json() as { archivo: string; url: string };
    expect(archivo).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    expect(almacenamiento.archivos.size).toBe(0);
    const visto = await pedir("GET", url);
    expect(visto.statusCode).toBe(200);
    expect(visto.headers["content-type"]).toBe("application/pdf");
    expect(visto.rawPayload.length).toBe(grande.length);
    expect((await app.inject({ url })).statusCode).toBe(401);
    expect((await app.inject({ url: `/api/archivos/fotos/${archivo}` })).statusCode).toBe(404);
    await app.close();
  });

  it("flujo: alta con su PDF, versión nueva, visado, conforme a obra y línea de tiempo", async () => {
    const { app, subirPlano, pedir, proyectoId } = await preparar();
    const archivo = async () => (await subirPlano(PDF)).json().archivo as string;
    const url = `/api/panel/proyectos/${proyectoId}/planos`;
    // Sin el PDF subido antes: 422.
    expect(
      (
        await pedir("POST", url, {
          nombre: "Planta baja",
          categoria: "municipal",
          archivo: "0b6f3d4e-7a1c-4c2e-9f3a-123456789abc.pdf",
          nota: null,
        })
      ).statusCode,
    ).toBe(422);
    const primero = await archivo();
    const creado = await pedir("POST", url, {
      nombre: "Planta baja",
      categoria: "municipal",
      archivo: primero,
      nota: "",
    });
    expect(creado.statusCode).toBe(201);
    let p = PlanoSchema.parse(creado.json());
    expect(p.versiones).toHaveLength(1);

    const estado = (numero: number, estado: string, fecha = HOY) =>
      pedir("POST", `/api/panel/planos/${p.id}/versiones/${numero}/estado`, {
        revision: p.revision,
        estado,
        fecha,
      });
    p = PlanoSchema.parse((await estado(1, "visado", "2026-12-01")).json());
    const version = await pedir("POST", `/api/panel/planos/${p.id}/versiones`, {
      revision: p.revision,
      archivo: await archivo(),
      nota: "Corrige el baño",
    });
    expect(version.statusCode).toBe(201);
    p = PlanoSchema.parse(version.json());
    // La más nueva primero.
    expect(p.versiones.map((v) => [v.numero, v.estado])).toEqual([
      [2, "borrador"],
      [1, "visado"],
    ]);
    // El mismo PDF otra vez: 422. Conforme a obra en una versión vieja: 422.
    expect(
      (
        await pedir("POST", `/api/panel/planos/${p.id}/versiones`, {
          revision: p.revision,
          archivo: primero,
          nota: null,
        })
      ).statusCode,
    ).toBe(422);
    expect((await estado(1, "conforme_a_obra")).statusCode).toBe(422);
    p = PlanoSchema.parse((await estado(2, "visado")).json());
    p = PlanoSchema.parse((await estado(2, "conforme_a_obra")).json());
    expect(p.versiones[0]!.estado).toBe("conforme_a_obra");
    // Con la revisión vieja: 409.
    expect(
      (
        await pedir("PUT", `/api/panel/planos/${p.id}`, {
          revision: p.revision - 1,
          nombre: "Planta",
          categoria: "arquitectura",
        })
      ).statusCode,
    ).toBe(409);
    const editado = await pedir("PUT", `/api/panel/planos/${p.id}`, {
      revision: p.revision,
      nombre: "Planta general",
      categoria: "arquitectura",
    });
    expect(editado.json()).toMatchObject({ nombre: "Planta general", categoria: "arquitectura" });

    const lista = PlanosSchema.parse((await pedir("GET", url)).json());
    expect(lista.map((x) => x.id)).toEqual([p.id]);
    const linea = LineaDeTiempoSchema.parse(
      (await pedir("GET", `/api/panel/proyectos/${proyectoId}/linea-de-tiempo`)).json(),
    );
    expect(linea.filter((e) => e.tipo === "plano").map((e) => e.titulo)).toEqual([
      "Plano «Planta general»: versión 1 visado",
      "Plano «Planta general»: versión 1 subida",
      "Plano «Planta general»: versión 2 subida",
      "Plano «Planta general»: versión 2 conforme a obra",
    ]);
    await app.close();
  });
});

describe("datos de ejemplo", () => {
  it("trámites con un aviso por vencer y uno vencido, y dos planos con PDF de verdad", async () => {
    const { app, contenedor, pedir } = await crearAppDePruebaConSesion();
    const c = contenedor;
    await cargarProyectoEjemplo(c.proyectos, c.contactos.guardar, HOY);
    await cargarPresupuestoEjemplo(c.repositoriosIndices, c.presupuestos, HOY);
    await cargarObraEjemplo({ ...c.presupuestos, ...c.obra, guardarContacto: c.contactos.guardar }, HOY);
    await cargarTramitesYPlanosEjemplo(
      {
        cargarIniciales: c.tramites.cargarIniciales,
        crearTramite: c.tramites.crear,
        guardarTramite: c.tramites.guardar,
        cambiarEstadoTramite: c.tramites.cambiarEstado,
        subirPlano: c.archivosObra.subirPlano,
        crearPlano: c.planos.crear,
        subirVersion: c.planos.subirVersion,
        cambiarEstadoPlano: c.planos.cambiarEstado,
      },
      HOY,
    );
    const avisos = TramitesResumenSchema.parse((await pedir("GET", "/api/panel/vencimientos")).json());
    expect(avisos.map((a) => a.aviso)).toEqual(["vencido", "por_vencer"]);
    const planos = PlanosSchema.parse((await pedir("GET", "/api/panel/proyectos/1/planos")).json());
    expect(planos.map((p) => [p.nombre, p.versiones.length])).toEqual([
      ["Plano municipal", 2],
      ["Estructura", 1],
    ]);
    const pdf = await pedir("GET", `/api/panel/archivos/obra/${planos[0]!.versiones[0]!.archivo}`);
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe("%PDF-");
    await app.close();
  });
});

async function crearAppDePruebaConSesion() {
  const prueba = await crearAppDePrueba();
  const sesion = await prueba.ingresar("arquitectura");
  const pedir = (method: "GET", url: string) => prueba.app.inject({ method, url, headers: sesion.cabeceras });
  return {
    ...prueba,
    contenedor: { ...prueba.contenedor, repositoriosIndices: prueba.repositorios.indices },
    pedir,
  };
}
