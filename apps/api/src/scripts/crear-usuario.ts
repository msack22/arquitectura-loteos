// Crea un usuario del panel. Pide los datos por teclado: la contraseña no queda en el historial de la terminal.
// Uso: npm run crear-usuario -w @asociados/api
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { CredencialesSchema, ROLES, RolSchema } from "@asociados/shared";
import { crearPool } from "../compartido/postgres.ts";
import { cargarConfig } from "../config.ts";
import { HasherArgon2 } from "../modulos/auth/infraestructura/hasherArgon2.ts";
import { UsuariosPostgres } from "../modulos/auth/infraestructura/postgres.ts";

const { DATABASE_URL } = cargarConfig();
if (!DATABASE_URL) throw new Error("Falta DATABASE_URL en .env");

let silencio = false;
const salida = new Writable({
  write(trozo, _codificacion, listo) {
    if (!silencio) process.stdout.write(trozo);
    listo();
  },
});
const rl = createInterface({ input: process.stdin, output: salida, terminal: true });

const email = (await rl.question("Email: ")).trim();
const nombre = (await rl.question("Nombre para mostrar: ")).trim();
const rol = RolSchema.parse((await rl.question(`Rol (${ROLES.join(", ")}): `)).trim());
process.stdout.write("Contraseña (mínimo 12 caracteres, no se ve al escribir): ");
silencio = true;
const contrasena = await rl.question("");
silencio = false;
process.stdout.write("\n");
rl.close();

if (contrasena.length < 12) throw new Error("La contraseña tiene que tener al menos 12 caracteres.");
if (!nombre || nombre.length > 80) throw new Error("Falta el nombre (hasta 80 caracteres).");
const credenciales = CredencialesSchema.parse({ email, contrasena });

const pool = crearPool(DATABASE_URL);
try {
  const usuario = await new UsuariosPostgres(pool).crear({
    email: credenciales.email,
    nombre,
    rol,
    hash: await new HasherArgon2().hashear(contrasena),
  });
  console.log(`Usuario ${usuario.id} creado con rol ${usuario.rol}.`);
} finally {
  await pool.end();
}
