import { LoteoGeoJSONSchema, type LoteoGeoJSON } from "@asociados/shared";
import { useEffect, useState } from "react";
import { cargarConfiguracion, type ConfigSitio } from "./configuracion";

export type Recurso<T> = { estado: "cargando" } | { estado: "listo"; datos: T } | { estado: "error" };

/** Lotes del loteo. Por ahora sale de `public/lotes.geojson`; en el Sprint 3 pasa a la API. */
export function useLoteo(url = "/lotes.geojson"): Recurso<LoteoGeoJSON> {
  const [recurso, setRecurso] = useState<Recurso<LoteoGeoJSON>>({ estado: "cargando" });
  useEffect(() => {
    const control = new AbortController();
    fetch(url, { signal: control.signal })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((json: unknown) => setRecurso({ estado: "listo", datos: LoteoGeoJSONSchema.parse(json) }))
      .catch(() => {
        if (!control.signal.aborted) setRecurso({ estado: "error" });
      });
    return () => control.abort();
  }, [url]);
  return recurso;
}

export function useConfiguracion(): ConfigSitio | null {
  const [config, setConfig] = useState<ConfigSitio | null>(null);
  useEffect(() => {
    let vigente = true;
    void cargarConfiguracion().then((c) => vigente && setConfig(c));
    return () => {
      vigente = false;
    };
  }, []);
  return config;
}
