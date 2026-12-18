# Ghost Specialty Coffee · Web

Web pública de Ghost Specialty Coffee & Brew Bar (El Peñón, Cali). Es un sitio estático: HTML, CSS y JavaScript sin framework ni dependencias, publicado en AWS Amplify Hosting con el dominio ghostcoffee.com.co.

Parte de la carpeta `firebase-migration/native-pilot/hosting/` del repo `ghost-coffe-web` (rama `firebase/full-migration`), sin el sistema de desayunos del hotel, sin funciones y sin la API del piloto.

## Estructura

- `public/index.html`: portada con Café, Repostería, Cocina y Visítanos.
- `public/404.html`: página de no encontrado.
- `public/cafe-assets/`: estilos, el script del video y las fotos, el video y los iconos.
- `amplify.yml`: build de Amplify (comprueba los enlaces y publica `public/`).
- `customHttp.yml`: encabezados de seguridad (CSP), `noindex` y caché.
- `amplify-redirects.json`: redirecciones (`/carta` va a la carta de QueRestó) y la página 404, para pegar en la consola de Amplify.

## Trabajar en local

```sh
node check.mjs                 # verifica que existan los archivos enlazados
npx serve public               # sirve la web en http://localhost:3000 (sin encabezados ni redirecciones)
```

## Publicar

Se publica sola en AWS Amplify: `master` en ghostcoffee.com.co (producción) y `develop` en dev.ghostcoffee.com.co (pruebas, con contraseña). Los cambios nuevos van en una rama propia con PR hacia `develop`. Los pasos para crear la app, las redirecciones y el dominio de GoDaddy están en [PUBLICAR.md](PUBLICAR.md).

La web todavía tiene `noindex` (en `index.html` y en `customHttp.yml`) para que no aparezca en buscadores. Quítalo cuando sea la web definitiva.
