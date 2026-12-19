import { CredencialesSchema } from "@asociados/shared";
import { useState, type FormEvent } from "react";
import { Navigate, useNavigate, useSearchParams } from "react-router";
import { Boton } from "../../componentes/Boton";
import { CampoTexto } from "../../componentes/Campo";
import { ImagenMarca } from "../../componentes/ImagenMarca";
import { mensajeDeError } from "../../datos/api";
import { useIngresar, useSesion } from "../../datos/sesion";
import { destinoSeguro } from "../RequiereSesion";
import estilos from "./Ingresar.module.css";
import { PanelInstalable } from "../PanelInstalable";

export function Ingresar() {
  const sesion = useSesion();
  const ingresar = useIngresar();
  const navegar = useNavigate();
  const [parametros] = useSearchParams();
  const [error, setError] = useState("");
  const destino = destinoSeguro(parametros.get("volver"));

  if (sesion.data) return <Navigate to={destino} replace />;

  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    const credenciales = CredencialesSchema.safeParse({
      email: datos.get("email"),
      contrasena: datos.get("contrasena"),
    });
    if (!credenciales.success) {
      setError("Revisá el email y la contraseña.");
      return;
    }
    setError("");
    ingresar.mutate(credenciales.data, {
      onSuccess: () => void navegar(destino, { replace: true }),
      onError: (err) => setError(mensajeDeError(err)),
    });
  }

  return (
    <main className={estilos.fondo}>
      <title>Ingresar al panel · Asociados</title>
      <meta name="robots" content="noindex" />
      <PanelInstalable />
      <form className={estilos.tarjeta} onSubmit={enviar} noValidate>
        <ImagenMarca archivo="logo.svg" alt="Asociados" className={estilos.logo} />
        <h1>Panel interno</h1>
        <p className={estilos.ayuda}>Ingresá con tu usuario del estudio.</p>
        <CampoTexto etiqueta="Email" name="email" type="email" autoComplete="username" required />
        <CampoTexto
          etiqueta="Contraseña"
          name="contrasena"
          type="password"
          autoComplete="current-password"
          required
        />
        <p className={estilos.error} role="alert">
          {error}
        </p>
        <Boton type="submit" anchoCompleto disabled={ingresar.isPending}>
          {ingresar.isPending ? "Ingresando…" : "Ingresar"}
        </Boton>
        <a href="/" className={estilos.volver}>
          Volver al sitio
        </a>
      </form>
    </main>
  );
}
