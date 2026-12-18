# Ghost Specialty Coffee · Web

Web pública de Ghost Specialty Coffee & Brew Bar (El Peñón, Cali). Es un sitio estático: HTML, CSS y JavaScript sin framework ni dependencias, publicado en Firebase Hosting.

Parte de la carpeta `firebase-migration/native-pilot/hosting/` del repo `ghost-coffe-web` (rama `firebase/full-migration`), sin el sistema de desayunos del hotel, sin funciones y sin la API del piloto.

## Estructura

- `public/index.html`: portada con Café, Repostería, Cocina y Visítanos.
- `public/404.html`: página de no encontrado.
- `public/cafe-assets/`: estilos, el script del video y las fotos, el video y los iconos.
- `firebase.json`: Hosting con encabezados de seguridad (CSP) y redirecciones (`/carta` va a la carta de QueRestó).

## Trabajar en local

```sh
node check.mjs                      # verifica que existan los archivos enlazados
npx firebase-tools emulators:start --only hosting   # sirve la web en http://127.0.0.1:5000
```

## Publicar

Todavía no hay un proyecto de Firebase asignado. Crea uno para la web (o elige uno existente) y luego:

```sh
npx firebase-tools login
npx firebase-tools use --add        # elige el proyecto
npx firebase-tools deploy --only hosting
```

La web todavía tiene `noindex` (en `index.html` y en `firebase.json`) para que no aparezca en buscadores. Quítalo cuando sea la web definitiva.
