import type { Config } from "./config.ts";
import { crearPool } from "./compartido/postgres.ts";
import { fechaEnArgentina, relojDelSistema, type Reloj } from "./compartido/reloj.ts";
import { cargarDatosEjemplo, cargarProyectoEjemplo } from "./datosEjemplo.ts";
import { SubirFoto, type Almacenamiento } from "./modulos/archivos/aplicacion/subirFoto.ts";
import { AlmacenamientoEnDisco } from "./modulos/archivos/infraestructura/disco.ts";
import type {
  Hasher,
  LimitadorIntentos,
  RepositorioSesiones,
  RepositorioUsuarios,
} from "./modulos/auth/aplicacion/puertos.ts";
import { CerrarSesion, IniciarSesion, ValidarSesion } from "./modulos/auth/aplicacion/sesiones.ts";
import { HasherArgon2 } from "./modulos/auth/infraestructura/hasherArgon2.ts";
import { LimitadorEnMemoria } from "./modulos/auth/infraestructura/limitadorEnMemoria.ts";
import { SesionesEnMemoria, UsuariosEnMemoria } from "./modulos/auth/infraestructura/memoria.ts";
import { SesionesPostgres, UsuariosPostgres } from "./modulos/auth/infraestructura/postgres.ts";
import { ListarConsultas, RegistrarConsulta } from "./modulos/consultas/aplicacion/casosDeUso.ts";
import { GuardarContacto, ListarContactos } from "./modulos/contactos/aplicacion/casosDeUso.ts";
import type { RepositorioContactos } from "./modulos/contactos/aplicacion/puertos.ts";
import { ContactosEnMemoria, ContactosPostgres } from "./modulos/contactos/infraestructura/repositorios.ts";
import type { RepositorioConsultas } from "./modulos/consultas/aplicacion/puertos.ts";
import { ConsultasEnMemoria, ConsultasPostgres } from "./modulos/consultas/infraestructura/repositorios.ts";
import {
  CambiarLote,
  ImportarPlano,
  ObtenerLoteoPanel,
  ObtenerLoteoPublico,
  VerHistorialLote,
} from "./modulos/loteos/aplicacion/casosDeUso.ts";
import type { EditorLoteos } from "./modulos/loteos/aplicacion/puertos.ts";
import { LoteosEnMemoria } from "./modulos/loteos/infraestructura/memoria.ts";
import { LoteosPostgres } from "./modulos/loteos/infraestructura/postgres.ts";
import {
  GuardarPropiedad,
  ListarPropiedades,
  ObtenerPropiedad,
} from "./modulos/propiedades/aplicacion/casosDeUso.ts";
import type { RepositorioPropiedades } from "./modulos/propiedades/aplicacion/puertos.ts";
import { PropiedadesEnMemoria } from "./modulos/propiedades/infraestructura/memoria.ts";
import { PropiedadesPostgres } from "./modulos/propiedades/infraestructura/postgres.ts";
import {
  AgregarHito,
  AnularCobro,
  BorrarHito,
  CambiarEtapa,
  CrearProyecto,
  EditarProyecto,
  ListarProyectos,
  ObtenerProyecto,
  RegistrarCobro,
  VerLineaDeTiempo,
} from "./modulos/proyectos/aplicacion/casosDeUso.ts";
import { FuenteHitos, fuenteDelProyecto } from "./modulos/proyectos/aplicacion/fuentes.ts";
import type {
  ConsultaLotes,
  EditorProyectos,
  RepositorioHitos,
} from "./modulos/proyectos/aplicacion/puertos.ts";
import { HitosEnMemoria, ProyectosEnMemoria } from "./modulos/proyectos/infraestructura/memoria.ts";
import { HitosPostgres, ProyectosPostgres } from "./modulos/proyectos/infraestructura/postgres.ts";
import { ConsultarSalud } from "./modulos/salud/aplicacion/consultarSalud.ts";
import type { VerificadorBase } from "./modulos/salud/aplicacion/puertos.ts";
import { VerificadorPostgres, VerificadorSinBase } from "./modulos/salud/infraestructura/verificadores.ts";

/**
 * Raíz de composición: el único lugar que elige implementaciones concretas (docs/ARQUITECTURA.md).
 * Con DATABASE_URL todo va a Postgres/PostGIS; sin ella, a memoria con los datos de ejemplo.
 */
export interface Repositorios {
  usuarios: RepositorioUsuarios;
  sesiones: RepositorioSesiones;
  propiedades: RepositorioPropiedades;
  loteos: EditorLoteos;
  consultas: RepositorioConsultas;
  contactos: RepositorioContactos;
  proyectos: EditorProyectos;
  hitos: RepositorioHitos;
}

export interface Sustituciones {
  verificadorBase?: VerificadorBase;
  repositorios?: Repositorios;
  reloj?: Reloj;
  hasher?: Hasher;
  limitador?: LimitadorIntentos;
  almacenamiento?: Almacenamiento;
}

export function crearContenedor(config: Config, s: Sustituciones = {}) {
  const pool = config.DATABASE_URL && !s.repositorios ? crearPool(config.DATABASE_URL) : null;
  const repos: Repositorios =
    s.repositorios ??
    (pool
      ? {
          usuarios: new UsuariosPostgres(pool),
          sesiones: new SesionesPostgres(pool),
          propiedades: new PropiedadesPostgres(pool),
          loteos: new LoteosPostgres(pool),
          consultas: new ConsultasPostgres(pool),
          contactos: new ContactosPostgres(pool),
          proyectos: new ProyectosPostgres(pool),
          hitos: new HitosPostgres(pool),
        }
      : {
          usuarios: new UsuariosEnMemoria(),
          sesiones: new SesionesEnMemoria(),
          propiedades: new PropiedadesEnMemoria(),
          loteos: new LoteosEnMemoria(),
          consultas: new ConsultasEnMemoria(),
          contactos: new ContactosEnMemoria(),
          proyectos: new ProyectosEnMemoria(),
          hitos: new HitosEnMemoria(),
        });
  const reloj = s.reloj ?? relojDelSistema;
  const hasher = s.hasher ?? new HasherArgon2();
  const almacenamiento = s.almacenamiento ?? new AlmacenamientoEnDisco(config.CARPETA_ARCHIVOS);
  const verificadorBase =
    s.verificadorBase ??
    (config.DATABASE_URL ? new VerificadorPostgres(config.DATABASE_URL) : new VerificadorSinBase());

  const obtenerPropiedad = new ObtenerPropiedad(repos.propiedades);
  const importarPlano = new ImportarPlano(repos.loteos, obtenerPropiedad, reloj);
  // Adaptador hacia loteos: proyectos solo necesita saber si un lote existe.
  const lotes: ConsultaLotes = {
    existeLote: async (propiedadId, loteId) => (await repos.loteos.lote(propiedadId, loteId)) !== null,
  };
  const { proyectos: rp, hitos, contactos } = repos;
  // Fuentes de la línea de tiempo: los módulos de trámites (Sprint 7) y obra (Sprint 8) suman la suya acá.
  const fuentesLineaDeTiempo = [fuenteDelProyecto, new FuenteHitos(hitos)];
  const casosContactos = { listar: new ListarContactos(contactos), guardar: new GuardarContacto(contactos) };
  const proyectos = {
    listar: new ListarProyectos(rp, contactos),
    obtener: new ObtenerProyecto(rp, hitos, contactos, reloj),
    crear: new CrearProyecto(rp, hitos, contactos, lotes, reloj),
    editar: new EditarProyecto(rp, hitos, contactos, lotes, reloj),
    cambiarEtapa: new CambiarEtapa(rp, hitos, contactos, reloj),
    registrarCobro: new RegistrarCobro(rp, hitos, contactos, reloj),
    anularCobro: new AnularCobro(rp, hitos, contactos, reloj),
    agregarHito: new AgregarHito(rp, hitos, contactos, reloj),
    borrarHito: new BorrarHito(rp, hitos, contactos, reloj),
    lineaDeTiempo: new VerLineaDeTiempo(rp, fuentesLineaDeTiempo, reloj),
  };

  return {
    consultarSalud: new ConsultarSalud(verificadorBase),
    auth: {
      iniciar: new IniciarSesion(
        repos.usuarios,
        repos.sesiones,
        hasher,
        s.limitador ?? new LimitadorEnMemoria(),
        reloj,
      ),
      validar: new ValidarSesion(repos.usuarios, repos.sesiones, reloj),
      cerrar: new CerrarSesion(repos.sesiones),
    },
    propiedades: {
      listar: new ListarPropiedades(repos.propiedades),
      obtener: obtenerPropiedad,
      guardar: new GuardarPropiedad(repos.propiedades),
    },
    loteos: {
      publico: new ObtenerLoteoPublico(repos.loteos, reloj),
      panel: new ObtenerLoteoPanel(repos.loteos, reloj),
      cambiar: new CambiarLote(repos.loteos, reloj),
      historial: new VerHistorialLote(repos.loteos),
      importar: importarPlano,
    },
    consultas: {
      registrar: new RegistrarConsulta(repos.consultas, reloj),
      listar: new ListarConsultas(repos.consultas),
    },
    fotos: { subir: new SubirFoto(almacenamiento), almacenamiento },
    contactos: casosContactos,
    proyectos,

    /** Sin base: carga los ejemplos y el usuario de desarrollo (si está en .env). */
    async preparar() {
      if (pool || s.repositorios) return;
      await cargarDatosEjemplo(repos.propiedades, importarPlano);
      await cargarProyectoEjemplo(proyectos, casosContactos.guardar, fechaEnArgentina(reloj.ahora()));
      if (config.USUARIO_DESARROLLO_EMAIL && config.USUARIO_DESARROLLO_CONTRASENA) {
        await repos.usuarios.crear({
          email: config.USUARIO_DESARROLLO_EMAIL.toLowerCase(),
          nombre: "Usuario de desarrollo",
          rol: "admin",
          hash: await hasher.hashear(config.USUARIO_DESARROLLO_CONTRASENA),
        });
      }
    },

    async cerrar() {
      await pool?.end();
    },
  };
}

export type Contenedor = ReturnType<typeof crearContenedor>;
