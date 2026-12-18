# Publicar en AWS Amplify con ghostcoffee.com.co

La web se publica en **AWS Amplify Hosting** (el servicio clásico de la consola de Amplify), conectado a este repo de GitHub, con dos entornos:

| Rama | Entorno | Dirección |
| --- | --- | --- |
| `master` | Producción | https://ghostcoffee.com.co |
| `develop` | Pruebas, con contraseña | https://dev.ghostcoffee.com.co |

Cada push a una de esas ramas vuelve a publicar su entorno solo.

## Cómo se trabaja

1. Cada cambio nuevo va en su propia rama, sacada de `develop` (por ejemplo `feature/horarios`).
2. Se abre un PR hacia `develop`. Al unirlo, se publica en dev.ghostcoffee.com.co para revisarlo.
3. Cuando lo que hay en `develop` está bien, se abre un PR de `develop` hacia `master`. Al unirlo, sale a producción.
4. Un arreglo urgente en producción puede ir en un PR directo a `master`; después se une `master` en `develop` para que no se pierda.

Opcional: con las **Previews** de Amplify, cada PR hacia `develop` tiene además su propia URL temporal, que se borra al cerrar el PR. Sirve para revisar un cambio antes de unirlo, pero no hace falta para empezar.

## Por qué Amplify Hosting y no el nuevo AWS Amplify (Gen 3)

AWS presentó en re:Invent 2026 un "nuevo AWS Amplify" (Gen 3, con `amplify.jsonc`). Su propia guía dice que **un sitio estático no puede poner encabezados propios** ni una página 404 propia, y que esos sitios se quedan en Amplify Hosting por ahora. Esta web necesita los dos: la política de seguridad (CSP), el `noindex` mientras no se lance y `404.html`. Por eso usamos Amplify Hosting.

- [Comparación Gen 3 vs Amplify Hosting](https://docs.aws.amazon.com/amplify/latest/userguide/amplify-gen3-vs-amplify-hosting.html)
- [Pasos de migración (límites de sitios estáticos)](https://docs.aws.amazon.com/amplify/latest/userguide/migrate-app.html)

## Archivos del repo

| Archivo | Para qué |
| --- | --- |
| `amplify.yml` | Build: corre `node check.mjs` y publica `public/`. |
| `customHttp.yml` | Encabezados: CSP, `noindex`, `nosniff`, HSTS y caché de `/cafe-assets/`. Amplify lo lee solo. |
| `amplify-redirects.json` | Redirecciones (`/carta` → QueRestó, etc.) y la página 404. Amplify Hosting no las lee del repo: se pegan una vez en la consola (paso 3). |

## 1. Crear la app (una vez)

1. Entra a la consola de AWS → **AWS Amplify**. Si te ofrece el nuevo AWS Amplify, busca el enlace a **Amplify Hosting** (la guía clásica está en [docs.aws.amazon.com/amplify/hosting](https://docs.aws.amazon.com/amplify/hosting/userguide/welcome.html)).
2. Región sugerida: **us-east-1 (N. Virginia)**. La web se sirve por CloudFront en todo el mundo, así que la región casi no cambia la velocidad en Cali.
3. **Create new app** → **GitHub** → autoriza a AWS Amplify sobre el repo `wlwzrd/ghost-specialty-coffee-web` → rama `master`.
4. En la configuración del build debe detectar `amplify.yml`. No cambies nada y guarda. El primer deploy da una URL tipo `https://master.xxxxxx.amplifyapp.com`.
5. En la app → **Add branch** (o **Connect branch**) → `develop`. Queda en `https://develop.xxxxxx.amplifyapp.com`.
6. Contraseña para `develop`: **Hosting → Access control → Manage access** → en `develop` elige **Restricted - password required**, con un usuario y una contraseña. Deja `master` en **Publicly viewable**.

## 2. Comprobar los encabezados

En una terminal (o en las herramientas de desarrollo del navegador):

```sh
curl -sI https://master.xxxxxx.amplifyapp.com/ | grep -iE 'content-security|x-robots|strict-transport'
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

El dominio sigue registrado en GoDaddy (se renueva allá). Lo que cambia es quién maneja el DNS.

### Opción recomendada: DNS en Route 53

Como el resto de la infraestructura va a estar en AWS, lo más simple es pasar el DNS a Route 53 (cuesta unos USD 0,50 al mes por la zona). Amplify crea solo los registros, el certificado HTTPS y la raíz `ghostcoffee.com.co` funciona sin trucos.

1. **Antes de tocar nada**, en GoDaddy → *Mis productos* → `ghostcoffee.com.co` → **DNS**, anota (o exporta) todos los registros. Si hay correo con el dominio (registros **MX**, y TXT de SPF/DKIM), hay que copiarlos a Route 53 o el correo deja de llegar.
2. AWS → **Route 53 → Hosted zones → Create hosted zone** → `ghostcoffee.com.co`, pública. Copia los 4 servidores de nombres (NS) que te da.
3. Crea en Route 53 los registros MX/TXT que anotaste en el paso 1 (si los había).
4. GoDaddy → `ghostcoffee.com.co` → **DNS → Nameservers → Change → "I'll use my own nameservers"** → pega los 4 NS de Route 53. El cambio tarda desde minutos hasta 48 horas.
5. Amplify → la app → **Hosting → Custom domains → Add domain** → `ghostcoffee.com.co` → **Configure domain**. Deja la raíz y `www` apuntando a `master`, con `www` redirigiendo a la raíz, y agrega el subdominio `dev` apuntando a `develop`. Amplify ve la zona de Route 53 y crea los registros solo.
6. Espera a que el estado diga **Available** (el certificado puede tardar hasta 1 hora después de que el DNS haya cambiado).

### Alternativa: dejar el DNS en GoDaddy

Funciona, pero GoDaddy no deja apuntar la raíz (`ghostcoffee.com.co`) a Amplify con un CNAME. Habría que servir la web en `www.ghostcoffee.com.co` y usar el reenvío (*Forwarding*) de GoDaddy de la raíz a `https://www...`, que a veces falla con HTTPS en la raíz.

1. Amplify → **Custom domains → Add domain** → `ghostcoffee.com.co` → **Configure domain** → elige configurar el DNS manualmente.
2. En GoDaddy → **DNS**, crea los dos CNAME que muestra Amplify: el de verificación del certificado (nombre raro tipo `_abc123...`) `www` → `xxxxx.cloudfront.net` y `dev` → el valor que muestre para `develop`.
3. En GoDaddy → **Forwarding** → reenvía `ghostcoffee.com.co` a `https://www.ghostcoffee.com.co`, permanente (301).

Guía de AWS: [GoDaddy y Amplify](https://docs.aws.amazon.com/amplify/latest/userguide/to-add-a-custom-domain-managed-by-godaddy.html).

## 5. El día del lanzamiento

Quita el `noindex` en los dos sitios con un PR hacia `develop`, y luego pásalo a `master` como cualquier cambio. `develop` sigue protegido con contraseña, así que los buscadores no lo ven:

- `public/index.html`: la línea `<meta name="robots" content="noindex,nofollow">`.
- `customHttp.yml`: el encabezado `X-Robots-Tag`.

## Costo aproximado

Amplify Hosting cobra igual por cada rama: minutos de build, GB guardados y GB servidos, y tiene capa gratuita los primeros 12 meses de una cuenta nueva. Para una web de este tamaño (unos MB, sin build pesado) el costo esperado es de centavos a pocos dólares al mes. Revisa los precios actuales en [aws.amazon.com/amplify/pricing](https://aws.amazon.com/amplify/pricing/).
