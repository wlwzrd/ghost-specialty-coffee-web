# Publicar en AWS Amplify con ghostcoffee.com.co

La web se publica en **AWS Amplify Hosting** (el servicio clásico de la consola de Amplify), conectado a este repo de GitHub, con dos entornos:

| Rama | Entorno | Dirección |
| --- | --- | --- |
| `main` | Producción | https://ghostcoffee.com.co |
| `develop` | Pruebas, con contraseña | https://dev.ghostcoffee.com.co |

Cada push a una de esas ramas vuelve a publicar su entorno solo.

## Cómo se trabaja

1. Cada cambio nuevo va en su propia rama, sacada de `develop` (por ejemplo `feature/horarios`).
2. Se abre un PR hacia `develop`. Al unirlo, se publica en dev.ghostcoffee.com.co para revisarlo.
3. Cuando lo que hay en `develop` está bien, se abre un PR de `develop` hacia `main`. Al unirlo, sale a producción.
4. Un arreglo urgente en producción puede ir en un PR directo a `main`; después se une `main` en `develop` para que no se pierda.

Opcional: con las **Previews** de Amplify, cada PR hacia `develop` tiene además su propia URL temporal, que se borra al cerrar el PR. Sirve para revisar un cambio antes de unirlo, pero no hace falta para empezar.

## Por qué Amplify Hosting y no el nuevo AWS Amplify (Gen 3)

AWS presentó en re:Invent 2026 un "nuevo AWS Amplify" (Gen 3, con `amplify.jsonc`). Su propia guía dice que **un sitio estático no puede poner encabezados propios** ni una página 404 propia, y que esos sitios se quedan en Amplify Hosting por ahora. Esta web necesita los dos: la política de seguridad (CSP) y `404.html`. Por eso usamos Amplify Hosting.

- [Comparación Gen 3 vs Amplify Hosting](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html)
- [Pasos de migración (límites de sitios estáticos)](https://docs.aws.amazon.com/amplify/latest/userguide/migrate-app.html)

## Archivos del repo

| Archivo | Para qué |
| --- | --- |
| `amplify.yml` | Build: instala Node 22, corre `npm ci` y `npm test` (construye con Astro y prueba) y publica `dist/`. |
| `customHttp.yml` | Encabezados: CSP, `nosniff`, HSTS y caché de `/images/` y `/_astro/`. Amplify lo lee solo. |
| `amplify-redirects.json` | Redirecciones (`/carta`, `/cafe`, `/reposteria`, `/cocina` y `/visitanos` → su `.html`, etc.) y la página 404. Amplify Hosting no las lee del repo: se pegan una vez en la consola (paso 3). |

## 1. Crear la app (una vez)

1. Entra a la consola de AWS → **AWS Amplify**. Si te ofrece el nuevo AWS Amplify, busca el enlace a **Amplify Hosting** (la guía clásica está en [docs.aws.amazon.com/amplify/hosting](https://docs.aws.amazon.com/amplify/hosting/userguide/welcome.html)).
2. Región sugerida: **us-east-1 (N. Virginia)**. La web se sirve por CloudFront en todo el mundo, así que la región casi no cambia la velocidad en Cali.
3. **Create new app** → **GitHub** → autoriza a AWS Amplify sobre el repo `wlwzrd/ghost-specialty-coffee-web` → rama `main`.
4. En la configuración del build debe detectar `amplify.yml`. No cambies nada y guarda. El primer deploy da una URL tipo `https://main.xxxxxx.amplifyapp.com`.
5. En la app → **Add branch** (o **Connect branch**) → `develop`. Queda en `https://develop.xxxxxx.amplifyapp.com`.
6. Contraseña para `develop`: **Hosting → Access control → Manage access** → en `develop` elige **Restricted - password required**, con un usuario y una contraseña. Deja `main` en **Publicly viewable**.

## 2. Comprobar los encabezados

En una terminal (o en las herramientas de desarrollo del navegador):

```sh
curl -sI https://main.xxxxxx.amplifyapp.com/ | grep -iE 'content-security|strict-transport'
```

Deben salir las tres líneas.

## 3. Redirecciones y 404 (una vez)

Consola de la app → **Hosting → Rewrites and redirects** → **Manage redirects** → editor JSON → pega el contenido de `amplify-redirects.json` → **Save**.

Con la AWS CLI se puede hacer lo mismo:

```sh
aws amplify update-app --app-id <APP_ID> --custom-rules file://amplify-redirects.json
```

Si cambias `amplify-redirects.json`, vuelve a pegarlo: Amplify no lo toma del repo.

## 4. Dominio ghostcoffee.com.co (GoDaddy)

El dominio está registrado en GoDaddy y **el DNS se quedó en GoDaddy** (no se usa Route 53). La web se sirve en `www.ghostcoffee.com.co`; la raíz `ghostcoffee.com.co` se reenvía a `www`, porque GoDaddy no deja apuntar la raíz a Amplify con un CNAME.

### Cómo está configurado

| Nombre en GoDaddy | Tipo | Apunta a |
| --- | --- | --- |
| `_xxxx...` (lo da Amplify) | CNAME | Validación del certificado HTTPS (`...acm-validations.aws`). No borrar: renueva el certificado. |
| `www` | CNAME | `xxxxx.cloudfront.net` (lo da Amplify para `main`) |
| `dev` | CNAME | El valor que da Amplify para `develop` |
| `@` (raíz) | Forwarding | `https://www.ghostcoffee.com.co`, permanente (301) |

### Pasos para rehacerlo

1. Amplify → **Hosting → Custom domains → Add domain** → `ghostcoffee.com.co` → **Configure domain** → configurar el DNS manualmente. `www` va a `main` y `dev` a `develop`.
2. En GoDaddy → `ghostcoffee.com.co` → **DNS**, crea los CNAME que muestra Amplify (tabla de arriba).
3. En GoDaddy → **Forwarding** → reenvía `ghostcoffee.com.co` a `https://www.ghostcoffee.com.co`, permanente (301).
4. Espera a que Amplify diga **Available** (el certificado puede tardar hasta 1 hora).

Límite: el reenvío de GoDaddy de la raíz puede fallar con `https://ghostcoffee.com.co` (sin www), porque GoDaddy no siempre tiene certificado para su reenvío. Si eso molesta, la salida es pasar el DNS a Route 53 (unos USD 0,50 al mes): se crea la zona, se copian **todos** los registros de GoDaddy (sobre todo MX y TXT del correo), se cambian los nameservers en GoDaddy y Amplify maneja la raíz directamente.

Guía de AWS: [GoDaddy y Amplify](https://docs.aws.amazon.com/amplify/latest/userguide/to-add-a-custom-domain-managed-by-godaddy.html).

## 5. Buscadores

La web se lanzó el 18 de diciembre de 2026: ya no tiene `noindex`. `public/robots.txt` permite todo y apunta a `public/sitemap.xml`, y la portada declara `https://www.ghostcoffee.com.co/` como dirección canónica.

`dev.ghostcoffee.com.co` no aparece en buscadores porque pide contraseña: no le quites la protección de **Access control**.

Opcional: registra `https://www.ghostcoffee.com.co` en [Google Search Console](https://search.google.com/search-console) y envía el sitemap para que Google la encuentre antes.

## Costo aproximado

Amplify Hosting cobra igual por cada rama: minutos de build, GB guardados y GB servidos, y tiene capa gratuita los primeros 12 meses de una cuenta nueva. Para una web de este tamaño (unos MB, sin build pesado) el costo esperado es de centavos a pocos dólares al mes. Revisa los precios actuales en [aws.amazon.com/amplify/pricing](https://aws.amazon.com/amplify/pricing/).
