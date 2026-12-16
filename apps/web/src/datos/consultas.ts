import { QueryClient } from "@tanstack/react-query";
import { ErrorApi } from "./api";

export function crearClienteConsultas() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 5 * 60_000,
        // Un 4xx no se arregla reintentando.
        retry: (intentos, error) => !(error instanceof ErrorApi && error.status < 500) && intentos < 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}
