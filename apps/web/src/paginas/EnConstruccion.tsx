import { Link } from "react-router";

export function EnConstruccion({ titulo }: { titulo: string }) {
  return (
    <section className="contenedor" style={{ paddingBlock: 80, minHeight: "50vh" }}>
      <h1 style={{ marginTop: 0 }}>{titulo}</h1>
      <p>Esta sección se arma en los próximos sprints.</p>
      <Link to="/">Volver al inicio</Link>
    </section>
  );
}
