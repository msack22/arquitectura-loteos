import type { DatosLoteo, PresentacionLoteo, RegistroHistorial } from "@asociados/shared";
import type { Loteo, LoteGuardado } from "../dominio/lote.ts";
import type { EditorLoteos } from "../aplicacion/puertos.ts";

const copiar = <T>(v: T): T => structuredClone(v);
const mismosDatos = (a: LoteGuardado, b: LoteGuardado) =>
  a.estado === b.estado && a.precio_usd === b.precio_usd && a.reserva_vence_el === b.reserva_vence_el;
const orden = (a: LoteGuardado, b: LoteGuardado) =>
  a.manzana.localeCompare(b.manzana, "es", { numeric: true }) || a.lote - b.lote;

export class LoteosEnMemoria implements EditorLoteos {
  private readonly loteos = new Map<number, Loteo>();
  private readonly registros = new Map<string, RegistroHistorial[]>();

  async loteo(propiedadId: number) {
    const l = this.loteos.get(propiedadId);
    return l ? copiar({ ...l, lotes: [...l.lotes].sort(orden) }) : null;
  }

  async lote(propiedadId: number, loteId: string) {
    const l = this.loteos.get(propiedadId)?.lotes.find((x) => x.id === loteId);
    return l ? copiar(l) : null;
  }

  async guardarCambio(
    propiedadId: number,
    antes: LoteGuardado,
    despues: LoteGuardado,
    historial: RegistroHistorial[],
  ) {
    const lotes = this.loteos.get(propiedadId)?.lotes;
    const i = lotes?.findIndex((x) => x.id === antes.id) ?? -1;
    if (!lotes || i < 0 || !mismosDatos(lotes[i]!, antes)) return false;
    lotes[i] = copiar(despues);
    const clave = `${propiedadId}/${antes.id}`;
    this.registros.set(clave, [...copiar(historial), ...(this.registros.get(clave) ?? [])]);
    return true;
  }

  async historial(propiedadId: number, loteId: string) {
    return copiar(this.registros.get(`${propiedadId}/${loteId}`) ?? []);
  }

  async guardarPresentacion(propiedadId: number, presentacion: PresentacionLoteo) {
    const l = this.loteos.get(propiedadId);
    if (!l) return false;
    l.datos.presentacion = copiar(presentacion);
    return true;
  }

  async importar(propiedadId: number, datos: DatosLoteo, guardar: LoteGuardado[], borrar: string[]) {
    const previo = this.loteos.get(propiedadId);
    const quedan = (previo?.lotes ?? []).filter(
      (l) => !borrar.includes(l.id) && !guardar.some((g) => g.id === l.id),
    );
    const nuevos = {
      ...copiar(datos),
      presentacion: copiar(previo?.datos.presentacion ?? datos.presentacion),
    };
    this.loteos.set(propiedadId, { datos: nuevos, lotes: [...quedan, ...copiar(guardar)] });
  }
}
