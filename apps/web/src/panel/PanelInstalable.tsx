/**
 * El panel se puede instalar en el celular como una app (PWA): ícono propio y pantalla completa, para cargar
 * visitas desde la obra. El manifiesto va solo en las páginas del panel: el sitio público no ofrece instalarse.
 * Sin service worker a propósito: los datos del panel son privados y no se guardan para usar sin conexión.
 */
export function PanelInstalable() {
  return (
    <>
      <link rel="manifest" href="/panel.webmanifest" />
      <meta name="theme-color" content="#b30d09" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content="Asociados" />
    </>
  );
}
