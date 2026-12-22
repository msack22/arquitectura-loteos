import type { Config } from "./config.ts";
import { crearPool } from "./compartido/postgres.ts";
import { fechaEnArgentina, relojDelSistema, type Reloj } from "./compartido/reloj.ts";
import {
  cargarDatosEjemplo,
  cargarObraEjemplo,
  cargarPresupuestoEjemplo,
  cargarTramitesYPlanosEjemplo,
  cargarProyectoEjemplo,
  cargarAlquileresEjemplo,
  cargarSeguimientoEjemplo,
} from "./datosEjemplo.ts";
import { join } from "node:path";
import {
  LeerArchivoDeObra,
  SubirArchivoDeObra,
  SubirPlanoPdf,
} from "./modulos/archivos/aplicacion/archivosDeObra.ts";
import { SubirFoto, type Almacenamiento } from "./modulos/archivos/aplicacion/subirFoto.ts";
import { SubirVideo } from "./modulos/archivos/aplicacion/subirVideo.ts";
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
  GuardarPresentacionLoteo,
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
import {
  BorrarTipoCambio,
  BorrarValorIndice,
  GuardarTipoCambio,
  GuardarValorIndice,
  VerIndices,
} from "./modulos/indices/aplicacion/casosDeUso.ts";
import type { RepositorioIndices } from "./modulos/indices/aplicacion/puertos.ts";
import { IndicesEnMemoria, IndicesPostgres } from "./modulos/indices/infraestructura/repositorios.ts";
import {
  CambiarEstadoVersion,
  CompararVersiones,
  CrearPresupuesto,
  CrearVersion,
  EmitirPdf,
  GuardarVersion,
  ListarPresupuestos,
  ObtenerPresupuesto,
  VerVersion,
} from "./modulos/presupuestos/aplicacion/casosDeUso.ts";
import { FuentePresupuestos } from "./modulos/presupuestos/aplicacion/fuente.ts";
import type {
  ConsultaProyectos,
  GeneradorPdf,
  RepositorioPresupuestos,
} from "./modulos/presupuestos/aplicacion/puertos.ts";
import { PresupuestosEnMemoria } from "./modulos/presupuestos/infraestructura/memoria.ts";
import { PdfkitPresupuestos } from "./modulos/presupuestos/infraestructura/pdfkit.ts";
import { PresupuestosPostgres } from "./modulos/presupuestos/infraestructura/postgres.ts";
import {
  AnularGasto,
  BorrarCertificado,
  CambiarEstadoCertificado,
  CrearCertificado,
  EmitirPdfCertificado,
  GuardarCertificado,
  RegistrarGasto,
  VerCertificado,
  VerTablero,
} from "./modulos/obra/aplicacion/casosDeUso.ts";
import { FuenteCertificados } from "./modulos/obra/aplicacion/fuente.ts";
import type {
  ConsultaPresupuestos,
  GeneradorPdfCertificado,
  RepositorioCertificados,
  RepositorioGastos,
} from "./modulos/obra/aplicacion/puertos.ts";
import type { PresupuestoReferencia } from "./modulos/obra/dominio/referencia.ts";
import { CertificadosEnMemoria, GastosEnMemoria } from "./modulos/obra/infraestructura/memoria.ts";
import { PdfkitCertificados } from "./modulos/obra/infraestructura/pdfkit.ts";
import { CertificadosPostgres, GastosPostgres } from "./modulos/obra/infraestructura/postgres.ts";
import { calcular, type PresupuestoGuardado } from "./modulos/presupuestos/dominio/presupuesto.ts";
import {
  CambiarEstadoVersionPlano,
  CrearPlano,
  EditarPlano,
  PlanosDelProyecto,
  SubirVersionPlano,
  VerPlano,
} from "./modulos/planos/aplicacion/casosDeUso.ts";
import { FuentePlanos } from "./modulos/planos/aplicacion/fuente.ts";
import type { RepositorioPlanos } from "./modulos/planos/aplicacion/puertos.ts";
import { PlanosEnMemoria, PlanosPostgres } from "./modulos/planos/infraestructura/repositorios.ts";
import {
  BorrarTramite,
  CambiarEstadoTramite,
  CargarPlantillasIniciales,
  CrearPlantillaTramite,
  CrearTramite,
  GuardarPlantillaTramite,
  GuardarTramite,
  ListarPlantillasTramite,
  TramitesDelProyecto,
  VerTramite,
  VerVencimientos,
} from "./modulos/tramites/aplicacion/casosDeUso.ts";
import { FuenteTramites } from "./modulos/tramites/aplicacion/fuente.ts";
import type {
  RepositorioPlantillasTramite,
  RepositorioTramites,
} from "./modulos/tramites/aplicacion/puertos.ts";
import { PlantillasTramiteEnMemoria, TramitesEnMemoria } from "./modulos/tramites/infraestructura/memoria.ts";
import { PlantillasTramitePostgres, TramitesPostgres } from "./modulos/tramites/infraestructura/postgres.ts";
import {
  AnularAsiento,
  BorrarPendiente,
  BorrarVisita,
  CrearPendiente,
  EmitirAsiento,
  GuardarPendiente,
  GuardarVisita,
  LibroDeObra,
  MarcarPendiente,
  PdfLibroDeObra,
  PendientesDelProyecto,
  RegistrarVisita,
  VerVisita,
  VisitasDelProyecto,
} from "./modulos/seguimiento/aplicacion/casosDeUso.ts";
import {
  FotoDelPortal,
  GenerarAccesoPortal,
  RevocarAccesoPortal,
  VerAccesoPortal,
  VerPortal,
} from "./modulos/portal/aplicacion/casosDeUso.ts";
import type { RepositorioAccesosPortal } from "./modulos/portal/aplicacion/puertos.ts";
import {
  avanceDeProyectos,
  certificadosParaElCliente,
  visitasParaElCliente,
} from "./modulos/portal/infraestructura/adaptadores.ts";
import {
  AccesosPortalEnMemoria,
  AccesosPortalPostgres,
} from "./modulos/portal/infraestructura/repositorios.ts";
import { FuenteSeguimiento } from "./modulos/seguimiento/aplicacion/fuente.ts";
import type {
  GeneradorPdfLibroObra,
  RepositorioLibroObra,
  RepositorioPendientes,
  RepositorioVisitas,
} from "./modulos/seguimiento/aplicacion/puertos.ts";
import { PdfkitLibroObra } from "./modulos/seguimiento/infraestructura/pdfkit.ts";
import {
  LibroObraEnMemoria,
  LibroObraPostgres,
  PendientesEnMemoria,
  PendientesPostgres,
  VisitasEnMemoria,
  VisitasPostgres,
} from "./modulos/seguimiento/infraestructura/repositorios.ts";
import {
  BorrarCobroAlquiler,
  BorrarContrato,
  CrearContrato,
  GuardarContrato,
  RegistrarCobroAlquiler,
  RescindirContrato,
  VerAlquileres,
  VerContrato,
} from "./modulos/alquileres/aplicacion/casosDeUso.ts";
import type {
  RepositorioCobrosAlquiler,
  RepositorioContratos,
} from "./modulos/alquileres/aplicacion/puertos.ts";
import {
  indicesParaAlquileres,
  propiedadesParaAlquileres,
} from "./modulos/alquileres/infraestructura/adaptadores.ts";
import {
  CobrosAlquilerEnMemoria,
  CobrosAlquilerPostgres,
  ContratosEnMemoria,
  ContratosPostgres,
} from "./modulos/alquileres/infraestructura/repositorios.ts";
import type { ModeloAsistente } from "./modulos/asistente/aplicacion/puertos.ts";
import { ResponderChat } from "./modulos/asistente/aplicacion/responderChat.ts";
import { crearChatOpenAI, ModeloLangChain } from "./modulos/asistente/infraestructura/langchain.ts";
import {
  ConversacionesEnMemoria,
  fuentePublicada,
  TopeDiarioEnMemoria,
} from "./modulos/asistente/infraestructura/memoria.ts";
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
  indices: RepositorioIndices;
  presupuestos: RepositorioPresupuestos;
  gastos: RepositorioGastos;
  certificados: RepositorioCertificados;
  plantillasTramite: RepositorioPlantillasTramite;
  tramites: RepositorioTramites;
  planos: RepositorioPlanos;
  visitas: RepositorioVisitas;
  libroObra: RepositorioLibroObra;
  pendientes: RepositorioPendientes;
  accesosPortal: RepositorioAccesosPortal;
  contratosAlquiler: RepositorioContratos;
  cobrosAlquiler: RepositorioCobrosAlquiler;
}

export interface Sustituciones {
  verificadorBase?: VerificadorBase;
  repositorios?: Repositorios;
  reloj?: Reloj;
  hasher?: Hasher;
  limitador?: LimitadorIntentos;
  almacenamiento?: Almacenamiento;
  /** Comprobantes y fotos de obra: privados, en otro lugar que las fotos públicas. */
  almacenamientoObra?: Almacenamiento;
  pdf?: GeneradorPdf;
  pdfCertificado?: GeneradorPdfCertificado;
  pdfLibroObra?: GeneradorPdfLibroObra;
  /** null: sin modelo (el chat deriva a WhatsApp). Si no se pasa, sale de la configuración. */
  modeloAsistente?: ModeloAsistente | null;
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
          indices: new IndicesPostgres(pool),
          presupuestos: new PresupuestosPostgres(pool),
          gastos: new GastosPostgres(pool),
          certificados: new CertificadosPostgres(pool),
          plantillasTramite: new PlantillasTramitePostgres(pool),
          tramites: new TramitesPostgres(pool),
          planos: new PlanosPostgres(pool),
          visitas: new VisitasPostgres(pool),
          libroObra: new LibroObraPostgres(pool),
          pendientes: new PendientesPostgres(pool),
          accesosPortal: new AccesosPortalPostgres(pool),
          contratosAlquiler: new ContratosPostgres(pool),
          cobrosAlquiler: new CobrosAlquilerPostgres(pool),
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
        });
  const reloj = s.reloj ?? relojDelSistema;
  const hasher = s.hasher ?? new HasherArgon2();
  const almacenamiento = s.almacenamiento ?? new AlmacenamientoEnDisco(config.CARPETA_ARCHIVOS);
  // Subcarpeta propia: la ruta pública de fotos solo acepta nombres sin barras, así que no llega acá.
  const almacenamientoObra =
    s.almacenamientoObra ?? new AlmacenamientoEnDisco(join(config.CARPETA_ARCHIVOS, "obra"));
  const verificadorBase =
    s.verificadorBase ??
    (config.DATABASE_URL ? new VerificadorPostgres(config.DATABASE_URL) : new VerificadorSinBase());

  const obtenerPropiedad = new ObtenerPropiedad(repos.propiedades);
  const importarPlano = new ImportarPlano(repos.loteos, obtenerPropiedad, reloj);
  const subirVideo = new SubirVideo(almacenamiento);
  const guardarPresentacion = new GuardarPresentacionLoteo(repos.loteos, subirVideo);
  // Adaptador hacia loteos: proyectos solo necesita saber si un lote existe.
  const lotes: ConsultaLotes = {
    existeLote: async (propiedadId, loteId) => (await repos.loteos.lote(propiedadId, loteId)) !== null,
  };
  const { proyectos: rp, hitos, contactos } = repos;
  // Adaptador hacia proyectos, contactos y loteos: lo que el presupuesto muestra del proyecto (y el PDF).
  const datosProyecto: ConsultaProyectos = {
    datos: async (id) => {
      const a = await rp.obtener(id);
      if (!a) return null;
      const p = a.proyecto;
      const u = p.ubicacion;
      const [cliente, loteo] = await Promise.all([
        contactos.obtener(p.cliente_id),
        u.tipo === "lote" ? repos.propiedades.obtener(u.propiedad_id) : null,
      ]);
      const ubicacion =
        u.tipo === "direccion"
          ? `${u.direccion}, ${u.localidad}`
          : `${loteo?.titulo ?? "Loteo"}, lote ${u.lote_id}`;
      return { id, nombre: p.nombre, cliente: cliente?.nombre ?? "—", ubicacion };
    },
  };
  // Adaptador hacia presupuestos: cada versión con el total de sus rubros, para medir la obra contra ella.
  const aReferencia = async (p: PresupuestoGuardado): Promise<PresupuestoReferencia | null> => {
    const proyecto = await datosProyecto.datos(p.proyecto_id);
    if (!proyecto) return null;
    return {
      id: p.id,
      titulo: p.titulo,
      proyecto,
      versiones: p.versiones.map((v) => {
        const { rubros, totales } = calcular(v);
        return {
          numero: v.numero,
          estado: v.estado,
          moneda: v.moneda,
          fecha: v.fecha,
          iva_pct: v.iva_pct,
          rubros: rubros.map((r) => ({ ref: r.ref, nombre: r.nombre, total: r.total })),
          costo_directo: totales.costo_directo,
          total: totales.total,
        };
      }),
    };
  };
  const consultaPresupuestos: ConsultaPresupuestos = {
    obtener: async (id) => {
      const p = await repos.presupuestos.obtener(id);
      return p ? aReferencia(p) : null;
    },
    delProyecto: async (proyectoId) => {
      const lista = await Promise.all(
        (await repos.presupuestos.listarDeProyecto(proyectoId)).map(aReferencia),
      );
      return lista.filter((p): p is PresupuestoReferencia => p !== null);
    },
  };
  const fuentesLineaDeTiempo = [
    fuenteDelProyecto,
    new FuenteHitos(hitos),
    new FuentePresupuestos(repos.presupuestos),
    new FuenteCertificados(consultaPresupuestos, repos.certificados),
    new FuenteTramites(repos.tramites),
    new FuentePlanos(repos.planos),
    new FuenteSeguimiento(repos.visitas, repos.libroObra, repos.pendientes),
  ];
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

  const { presupuestos: rps, indices: ri } = repos;
  const presupuestos = {
    listar: new ListarPresupuestos(rps, datosProyecto),
    crear: new CrearPresupuesto(rps, datosProyecto, ri, reloj),
    obtener: new ObtenerPresupuesto(rps, datosProyecto),
    verVersion: new VerVersion(rps, datosProyecto),
    guardarVersion: new GuardarVersion(rps, datosProyecto),
    crearVersion: new CrearVersion(rps, datosProyecto, ri, reloj),
    cambiarEstado: new CambiarEstadoVersion(rps, datosProyecto, reloj),
    comparar: new CompararVersiones(rps, datosProyecto),
    pdf: new EmitirPdf(rps, datosProyecto, s.pdf ?? new PdfkitPresupuestos()),
  };
  const dependenciasObra = {
    gastos: repos.gastos,
    certificados: repos.certificados,
    presupuestos: consultaPresupuestos,
    contactos,
    tiposDeCambio: ri,
    reloj,
  };
  const obra = {
    tablero: new VerTablero(dependenciasObra),
    registrarGasto: new RegistrarGasto(dependenciasObra),
    anularGasto: new AnularGasto(dependenciasObra),
    crearCertificado: new CrearCertificado(dependenciasObra),
    verCertificado: new VerCertificado(dependenciasObra),
    guardarCertificado: new GuardarCertificado(dependenciasObra),
    cambiarEstadoCertificado: new CambiarEstadoCertificado(dependenciasObra),
    borrarCertificado: new BorrarCertificado(dependenciasObra),
    pdfCertificado: new EmitirPdfCertificado(
      dependenciasObra,
      almacenamientoObra,
      s.pdfCertificado ?? new PdfkitCertificados(),
    ),
  };
  // Adaptador hacia proyectos: trámites y planos solo necesitan el nombre de la obra.
  const nombresDeProyectos = {
    nombre: async (id: number) => (await rp.obtener(id))?.proyecto.nombre ?? null,
  };
  const dependenciasTramites = {
    plantillas: repos.plantillasTramite,
    tramites: repos.tramites,
    proyectos: nombresDeProyectos,
    reloj,
  };
  const tramites = {
    plantillas: new ListarPlantillasTramite(dependenciasTramites),
    crearPlantilla: new CrearPlantillaTramite(dependenciasTramites),
    guardarPlantilla: new GuardarPlantillaTramite(dependenciasTramites),
    cargarIniciales: new CargarPlantillasIniciales(dependenciasTramites),
    delProyecto: new TramitesDelProyecto(dependenciasTramites),
    crear: new CrearTramite(dependenciasTramites),
    ver: new VerTramite(dependenciasTramites),
    guardar: new GuardarTramite(dependenciasTramites),
    cambiarEstado: new CambiarEstadoTramite(dependenciasTramites),
    borrar: new BorrarTramite(dependenciasTramites),
    vencimientos: new VerVencimientos(dependenciasTramites),
  };
  const dependenciasPlanos = {
    planos: repos.planos,
    archivos: almacenamientoObra,
    proyectos: nombresDeProyectos,
    reloj,
  };
  const planos = {
    delProyecto: new PlanosDelProyecto(dependenciasPlanos),
    crear: new CrearPlano(dependenciasPlanos),
    ver: new VerPlano(dependenciasPlanos),
    editar: new EditarPlano(dependenciasPlanos),
    subirVersion: new SubirVersionPlano(dependenciasPlanos),
    cambiarEstado: new CambiarEstadoVersionPlano(dependenciasPlanos),
  };
  const dependenciasSeguimiento = {
    visitas: repos.visitas,
    libro: repos.libroObra,
    pendientes: repos.pendientes,
    archivos: almacenamientoObra,
    proyectos: datosProyecto,
    reloj,
  };
  const seguimiento = {
    visitas: new VisitasDelProyecto(dependenciasSeguimiento),
    registrarVisita: new RegistrarVisita(dependenciasSeguimiento),
    verVisita: new VerVisita(dependenciasSeguimiento),
    guardarVisita: new GuardarVisita(dependenciasSeguimiento),
    borrarVisita: new BorrarVisita(dependenciasSeguimiento),
    libro: new LibroDeObra(dependenciasSeguimiento),
    emitirAsiento: new EmitirAsiento(dependenciasSeguimiento),
    anularAsiento: new AnularAsiento(dependenciasSeguimiento),
    pdfLibro: new PdfLibroDeObra(dependenciasSeguimiento, s.pdfLibroObra ?? new PdfkitLibroObra()),
    pendientes: new PendientesDelProyecto(dependenciasSeguimiento),
    crearPendiente: new CrearPendiente(dependenciasSeguimiento),
    guardarPendiente: new GuardarPendiente(dependenciasSeguimiento),
    marcarPendiente: new MarcarPendiente(dependenciasSeguimiento),
    borrarPendiente: new BorrarPendiente(dependenciasSeguimiento),
  };
  const dependenciasPortal = {
    accesos: repos.accesosPortal,
    avance: avanceDeProyectos(rp, datosProyecto, reloj),
    certificados: certificadosParaElCliente(consultaPresupuestos, repos.certificados),
    visitas: visitasParaElCliente(repos.visitas),
    fotos: almacenamientoObra,
    reloj,
  };
  const portal = {
    ver: new VerAccesoPortal(dependenciasPortal),
    generar: new GenerarAccesoPortal(dependenciasPortal),
    revocar: new RevocarAccesoPortal(dependenciasPortal),
    portal: new VerPortal(dependenciasPortal),
    foto: new FotoDelPortal(dependenciasPortal),
  };
  const dependenciasAlquileres = {
    contratos: repos.contratosAlquiler,
    cobros: repos.cobrosAlquiler,
    indices: indicesParaAlquileres(ri),
    propiedades: propiedadesParaAlquileres(repos.propiedades),
    reloj,
  };
  const alquileres = {
    ver: new VerAlquileres(dependenciasAlquileres),
    verContrato: new VerContrato(dependenciasAlquileres),
    crear: new CrearContrato(dependenciasAlquileres),
    guardar: new GuardarContrato(dependenciasAlquileres),
    rescindir: new RescindirContrato(dependenciasAlquileres),
    borrar: new BorrarContrato(dependenciasAlquileres),
    registrarCobro: new RegistrarCobroAlquiler(dependenciasAlquileres),
    borrarCobro: new BorrarCobroAlquiler(dependenciasAlquileres),
  };
  const asistente = new ResponderChat({
    modelo:
      s.modeloAsistente !== undefined
        ? s.modeloAsistente
        : config.NVIDIA_API_KEY
          ? new ModeloLangChain(
              config.LLM_MODELOS,
              crearChatOpenAI(config.NVIDIA_API_KEY, config.LLM_BASE_URL),
            )
          : null,
    conversaciones: new ConversacionesEnMemoria(),
    fuente: fuentePublicada(repos.propiedades, repos.loteos),
    tope: new TopeDiarioEnMemoria(config.ASISTENTE_TOPE_DIARIO),
    reloj,
  });
  const archivosObra = {
    subir: new SubirArchivoDeObra(almacenamientoObra),
    subirPlano: new SubirPlanoPdf(almacenamientoObra),
    leer: new LeerArchivoDeObra(almacenamientoObra),
  };
  const indices = {
    ver: new VerIndices(ri),
    guardarValor: new GuardarValorIndice(ri, reloj),
    borrarValor: new BorrarValorIndice(ri),
    guardarTipoCambio: new GuardarTipoCambio(ri, reloj),
    borrarTipoCambio: new BorrarTipoCambio(ri),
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
      presentacion: guardarPresentacion,
    },
    consultas: {
      registrar: new RegistrarConsulta(repos.consultas, reloj),
      listar: new ListarConsultas(repos.consultas),
    },
    fotos: { subir: new SubirFoto(almacenamiento), almacenamiento, subirVideo },
    archivosObra,
    contactos: casosContactos,
    proyectos,
    presupuestos,
    indices,
    obra,
    tramites,
    planos,
    seguimiento,
    portal,
    alquileres,
    asistente,

    /** Sin base: carga los ejemplos y el usuario de desarrollo (si está en .env). */
    async preparar() {
      if (pool || s.repositorios) return;
      await cargarDatosEjemplo(repos.propiedades, importarPlano, {
        almacenamiento,
        presentacion: guardarPresentacion,
      });
      await cargarProyectoEjemplo(proyectos, casosContactos.guardar, fechaEnArgentina(reloj.ahora()));
      await cargarPresupuestoEjemplo(ri, presupuestos, fechaEnArgentina(reloj.ahora()));
      await cargarObraEjemplo(
        { ...presupuestos, ...obra, guardarContacto: casosContactos.guardar },
        fechaEnArgentina(reloj.ahora()),
      );
      await cargarTramitesYPlanosEjemplo(
        {
          cargarIniciales: tramites.cargarIniciales,
          crearTramite: tramites.crear,
          guardarTramite: tramites.guardar,
          cambiarEstadoTramite: tramites.cambiarEstado,
          subirPlano: archivosObra.subirPlano,
          crearPlano: planos.crear,
          subirVersion: planos.subirVersion,
          cambiarEstadoPlano: planos.cambiarEstado,
        },
        fechaEnArgentina(reloj.ahora()),
      );
      await cargarSeguimientoEjemplo(seguimiento, fechaEnArgentina(reloj.ahora()));
      await cargarAlquileresEjemplo(ri, alquileres, fechaEnArgentina(reloj.ahora()));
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
