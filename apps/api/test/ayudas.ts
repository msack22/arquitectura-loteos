import {
  CobrosAlquilerEnMemoria,
  ContratosEnMemoria,
} from "../src/modulos/alquileres/infraestructura/repositorios.ts";
import { AccesosPortalEnMemoria } from "../src/modulos/portal/infraestructura/repositorios.ts";
import {
  LibroObraEnMemoria,
  PendientesEnMemoria,
  VisitasEnMemoria,
} from "../src/modulos/seguimiento/infraestructura/repositorios.ts";
import { CABECERA_CSRF, type Rol } from "@asociados/shared";
import { construirApp } from "../src/app.ts";
import { relojFijo } from "../src/compartido/reloj.ts";
import { cargarConfig } from "../src/config.ts";
import { crearContenedor, type Sustituciones } from "../src/contenedor.ts";
import type { Almacenamiento } from "../src/modulos/archivos/aplicacion/subirFoto.ts";
import type { Hasher } from "../src/modulos/auth/aplicacion/puertos.ts";
import { SesionesEnMemoria, UsuariosEnMemoria } from "../src/modulos/auth/infraestructura/memoria.ts";
import { ConsultasEnMemoria } from "../src/modulos/consultas/infraestructura/repositorios.ts";
import { ContactosEnMemoria } from "../src/modulos/contactos/infraestructura/repositorios.ts";
import { LoteosEnMemoria } from "../src/modulos/loteos/infraestructura/memoria.ts";
import { PropiedadesEnMemoria } from "../src/modulos/propiedades/infraestructura/memoria.ts";
import { HitosEnMemoria, ProyectosEnMemoria } from "../src/modulos/proyectos/infraestructura/memoria.ts";
import { IndicesEnMemoria } from "../src/modulos/indices/infraestructura/repositorios.ts";
import { PresupuestosEnMemoria } from "../src/modulos/presupuestos/infraestructura/memoria.ts";
import { CertificadosEnMemoria, GastosEnMemoria } from "../src/modulos/obra/infraestructura/memoria.ts";
import { PlanosEnMemoria } from "../src/modulos/planos/infraestructura/repositorios.ts";
import {
  PlantillasTramiteEnMemoria,
  TramitesEnMemoria,
} from "../src/modulos/tramites/infraestructura/memoria.ts";

export const HOY = "2026-12-16";
export const config = cargarConfig({ NODE_ENV: "test", LOG_LEVEL: "silent" });

/** Hasher rápido para pruebas de rutas (el real, argon2, se prueba aparte). */
export const hasherDePrueba: Hasher = {
  hashear: async (c) => `h:${c}`,
  verificar: async (h, c) => h === `h:${c}`,
};

export class AlmacenamientoDePrueba implements Almacenamiento {
  readonly archivos = new Map<string, Buffer>();
  async guardar(nombre: string, bytes: Buffer) {
    this.archivos.set(nombre, bytes);
  }
  async leer(nombre: string) {
    return this.archivos.get(nombre) ?? null;
  }
  async existe(nombre: string) {
    return this.archivos.has(nombre);
  }
}

export const CONTRASENA = "una-clave-larga-de-prueba";

/** App en memoria con los datos de ejemplo y un usuario por rol (`<rol>@ejemplo.test`). */
export async function crearAppDePrueba(extra: Partial<Sustituciones> = {}) {
  const repositorios = {
    usuarios: new UsuariosEnMemoria(),
    sesiones: new SesionesEnMemoria(),
    propiedades: new PropiedadesEnMemoria(),
    loteos: new LoteosEnMemoria(),
    consultas: new ConsultasEnMemoria(),
    contactos: new ContactosEnMemoria(),
    proyectos: new ProyectosEnMemoria(),
    hitos: new HitosEnMemoria(),
    indices: new IndicesEnMemoria(),
    presupuestos: new PresupuestosEnMemoria(),
    gastos: new GastosEnMemoria(),
    certificados: new CertificadosEnMemoria(),
    plantillasTramite: new PlantillasTramiteEnMemoria(),
    tramites: new TramitesEnMemoria(),
    planos: new PlanosEnMemoria(),
    visitas: new VisitasEnMemoria(),
    libroObra: new LibroObraEnMemoria(),
    pendientes: new PendientesEnMemoria(),
    accesosPortal: new AccesosPortalEnMemoria(),
    contratosAlquiler: new ContratosEnMemoria(),
    cobrosAlquiler: new CobrosAlquilerEnMemoria(),
  };
  for (const rol of ["admin", "arquitectura", "ventas", "cliente"] as Rol[]) {
    await repositorios.usuarios.crear({
      email: `${rol}@ejemplo.test`,
      nombre: `Persona ${rol}`,
      rol,
      hash: `h:${CONTRASENA}`,
    });
  }
  const almacenamiento = new AlmacenamientoDePrueba();
  const almacenamientoObra = new AlmacenamientoDePrueba();
  const contenedor = crearContenedor(config, {
    repositorios,
    reloj: relojFijo(`${HOY}T15:00:00Z`),
    hasher: hasherDePrueba,
    almacenamiento,
    almacenamientoObra,
    modeloAsistente: null,
    ...extra,
  });
  const { cargarDatosEjemplo } = await import("../src/datosEjemplo.ts");
  await cargarDatosEjemplo(repositorios.propiedades, contenedor.loteos.importar);
  const app = await construirApp(config, contenedor);

  async function ingresar(rol: Rol) {
    const res = await app.inject({
      method: "POST",
      url: "/api/auth/ingresar",
      payload: { email: `${rol}@ejemplo.test`, contrasena: CONTRASENA },
    });
    if (res.statusCode !== 200) throw new Error(`no se pudo ingresar: ${res.body}`);
    const cookie = res.cookies.find((c) => c.name === "sesion")!;
    const csrf = res.json().csrf as string;
    return {
      cookie: `sesion=${cookie.value}`,
      csrf,
      cabeceras: { cookie: `sesion=${cookie.value}`, [CABECERA_CSRF]: csrf },
    };
  }

  return { app, contenedor, repositorios, almacenamiento, almacenamientoObra, ingresar };
}
