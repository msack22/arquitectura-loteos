import { Link } from "react-router";

export function NoEncontrada() {
  return (
    <section className="contenedor" style={{ paddingBlock: 80, minHeight: "50vh" }}>
      <title>Página no encontrada | Estudios Asociados</title>
      <h1 style={{ marginTop: 0 }}>No encontramos esta página</h1>
      <p>Puede que la propiedad ya no esté publicada o que el enlace tenga un error.</p>
      <p>
        <Link to="/venta">Ver propiedades en venta</Link> · <Link to="/alquileres">Alquileres</Link> ·{" "}
        <Link to="/loteos">Loteos</Link> · <Link to="/">Inicio</Link>
      </p>
    </section>
  );
}
