const usd = new Intl.NumberFormat("es-AR", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const numero = new Intl.NumberFormat("es-AR");

export const formatearPrecio = (n: number) => (n > 0 ? usd.format(n) : "Consultar");
export const formatearSuperficie = (m2: number) => `${numero.format(m2)} m²`;
