# Servidor del brunch del hotel

Recibe los pedidos de `/hotel/breakfast`, les da un folio consecutivo, arma el comprobante en PDF con la firma del huésped y el sello de registro, guarda el PDF y el pedido, y envía el PDF por correo.

```
Tablet de la barra ──POST──▶ Lambda (Function URL) ──▶ DynamoDB  (folio, pedido, límites)
                                     │                 S3        (PDF firmados, cifrados y con versiones)
                                     └───────────────▶ SES       (correo con el PDF adjunto)
```

- `src/menu.json`: menú, horario (6:00 a 14:00), tarifa ($2.500 por pedido), habitaciones válidas y textos de datos personales. La página lee el mismo archivo.
- `src/handler.mjs`: rutas `POST /activar` y `POST /pedidos`.
- `src/pdf.mjs`: el comprobante. `src/correo.mjs`: el correo con adjunto.
- `template.yaml`: toda la infraestructura (SAM).

## Contra pedidos falsos

1. Solo los dispositivos de la barra con clave pueden pedir. La clave se escribe una vez en la tablet y queda guardada en ese navegador.
2. Solo se aceptan pedidos de 6:00 a 14:00 (hora de Cali) y habitaciones del 301 al 1010.
3. Máximo 4 pedidos por habitación y 40 por dispositivo en una misma hora.
4. Cada comprobante lleva firma, IP, hora, dispositivo, navegador, ubicación por GPS si la tablet la da, y una huella SHA-256 que queda guardada. Si alguien altera el PDF, la huella guardada ya no coincide con los datos.

## Desplegar (una vez por entorno)

Necesitas la [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) y la [SAM CLI](https://docs.aws.amazon.com/serverless-application-model/latest/developerguide/install-sam-cli.html) con tu cuenta configurada (`aws configure`). Usa la misma región para SES y para el stack.

### 1. Amazon SES (correo)

1. En la consola de SES, **Identities → Create identity → Domain** con `ghostcoffee.com.co` y Easy DKIM.
2. SES te da 3 registros CNAME. Agrégalos en GoDaddy (DNS del dominio). En unos minutos la identidad queda "Verified".
3. Mientras la cuenta esté en el *sandbox* de SES, solo se puede enviar a correos verificados. Para develop basta con verificar tu correo de pruebas (**Create identity → Email address**). Para producción, pide salir del sandbox (**Account dashboard → Request production access**).

### 2. Claves de los dispositivos

Genera una clave por dispositivo:

```sh
openssl rand -base64 30
```

El parámetro `DeviceKeys` va así: `Barra Ghost:CLAVE1,Tablet 2:CLAVE2`. Para quitar un dispositivo, despliega de nuevo sin su clave.

### 3. Desplegar

```sh
cd aws/brunch
npm ci --omit=dev
sam build
sam deploy --guided --stack-name ghost-brunch-dev
```

Respuestas para develop:

| Parámetro | Valor |
|---|---|
| Stage | `dev` |
| AllowedOrigin | `https://dev.ghostcoffee.com.co` |
| DeviceKeys | `Barra Ghost:...` |
| MailFrom | `brunch@ghostcoffee.com.co` |
| MailTo | tu correo de pruebas (verificado en SES) |

Para producción: `--stack-name ghost-brunch-prod`, `Stage=prod`, `AllowedOrigin=https://www.ghostcoffee.com.co` y los 3 correos reales separados por comas. Los folios de producción salen como `GH-000001`, los de develop como `PRUEBA-000001`.

### 4. Conectar la web

Al terminar, SAM muestra `ApiUrl`. En Amplify, en la rama correspondiente: **Hosting → Environment variables → `PUBLIC_BRUNCH_API`** = esa URL sin la barra final. Vuelve a publicar la rama. Sin esa variable, la página funciona en modo de prueba y no guarda ni envía nada.

En la tablet, abre `/hotel/breakfast`, escribe la clave del dispositivo y acepta el permiso de ubicación.

## Pruebas

```sh
cd aws/brunch && npm ci && npm test
```

Usan versiones falsas de DynamoDB, S3 y SES, así que no necesitan cuenta de AWS.

## Dónde quedan los datos

- PDF: bucket de S3 (salida `Bucket`), en `pedidos/AAAA-MM-DD/FOLIO.pdf`.
- Pedidos: tabla de DynamoDB (salida `Tabla`), clave `pedido#FOLIO`, con la huella SHA-256 de los datos y la del PDF, y si el correo salió (`enviado` o `error`).
- La tabla y el bucket no se borran aunque se elimine el stack.
