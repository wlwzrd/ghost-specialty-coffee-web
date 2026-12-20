# Ghost Specialty Coffee · Web

Web pública de Ghost Specialty Coffee & Brew Bar (El Peñón, Cali). Está hecha con [Astro](https://astro.build): se escribe en componentes y sale como HTML estático, sin JavaScript extra salvo el reproductor del video. Se publica en AWS Amplify Hosting con el dominio ghostcoffee.com.co.

## Estructura

```
├── public/              # se copia tal cual a la web
│   ├── images/          # fotos, video, logo e iconos
│   ├── favicon.ico
│   ├── robots.txt
│   └── sitemap.xml
├── src/
│   ├── sections/        # Hero, Barra, Cafe, Reposteria, Cocina, Visitanos
│   ├── components/      # BaseLayout, Navbar, Footer, Button, VideoFilm
│   ├── data/            # textos (copys.ts), repostería (productos.ts), enlaces y dirección (sitio.ts)
│   ├── styles/          # tokens.css (colores y fuentes) y global.css
│   ├── lib/             # video.ts (carga el video solo al pulsar Reproducir)
│   └── pages/           # index.astro y 404.astro; cada archivo es una página
├── tests/               # pruebas sobre la web construida (enlaces y CSP)
├── amplify.yml          # build de Amplify: npm ci, npm test y publica dist/
├── customHttp.yml       # encabezados de seguridad (CSP) y caché
├── amplify-redirects.json  # redirecciones y 404, para pegar en la consola de Amplify
├── .env.example
└── package.json
```

Para cambiar un texto, edita `src/data/copys.ts`. Para agregar un postre, sube la foto a `public/images/` y añade una línea en `src/data/productos.ts`. La carta (productos, descripciones y precios) está en `src/data/carta.ts`. La dirección, el enlace de pedidos en QueRestó y el Instagram están en `src/data/sitio.ts`.

La CSP solo permite estilos y scripts de la propia web, así que no se pueden poner `<script>` ni `style=""` en línea; `npm test` falla si aparece alguno.

## Brunch del hotel

`/hotel/brunch` es donde el huésped de bithotels El Peñón pide desde su habitación (con el QR del cuarto). `/hotel/breakfast` es la tablet de la barra: ve esos pedidos, toma pedidos en la barra y hace firmar al huésped al entregar. `/hotel/qr` imprime los QR. Ninguna sale en el menú ni en buscadores. Su servidor (PDF firmado, correo y registro) está en [aws/brunch/](aws/brunch/README.md), con los pasos para desplegarlo. El menú, el horario y la tarifa se cambian en `aws/brunch/src/menu.json`.

## Trabajar en local

Necesita Node 22.

```sh
npm install
npm run dev        # http://localhost:4321 con recarga automática
npm test           # construye en dist/ y corre las pruebas
npm run preview    # sirve dist/ (sin encabezados ni redirecciones de Amplify)
```

## Publicar

Se publica sola en AWS Amplify: `main` en ghostcoffee.com.co (producción) y `develop` en dev.ghostcoffee.com.co (pruebas, con contraseña). Los cambios nuevos van en una rama propia con PR hacia `develop`. Los pasos para crear la app, las redirecciones y el dominio de GoDaddy están en [PUBLICAR.md](PUBLICAR.md).

La web está abierta a buscadores (`public/robots.txt` y `public/sitemap.xml`). El entorno `develop` no se indexa porque tiene contraseña.
