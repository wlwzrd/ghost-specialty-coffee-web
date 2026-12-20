// Punto de entrada en AWS Lambda: conecta el handler con DynamoDB, S3 y SES.
// El SDK de AWS v3 ya viene en el runtime nodejs22.x; solo pdf-lib se empaqueta.
import { DynamoDBClient, UpdateItemCommand, PutItemCommand, ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3';
import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';
import { crearHandler } from './handler.mjs';

const { TABLE_NAME, BUCKET_NAME } = process.env;
const dynamo = new DynamoDBClient({});
const s3 = new S3Client({});
const ses = new SESv2Client({});

const datos = {
  async siguienteFolio() {
    const r = await dynamo.send(new UpdateItemCommand({
      TableName: TABLE_NAME, Key: { pk: { S: 'contador#folio' } },
      UpdateExpression: 'ADD n :uno', ExpressionAttributeValues: { ':uno': { N: '1' } }, ReturnValues: 'UPDATED_NEW',
    }));
    return Number(r.Attributes.n.N);
  },
  // Suma 1 al contador y devuelve false si ya llegó al máximo.
  async contar(pk, max, vence) {
    try {
      await dynamo.send(new UpdateItemCommand({
        TableName: TABLE_NAME, Key: { pk: { S: pk } },
        UpdateExpression: 'ADD n :uno SET vence = :vence',
        ConditionExpression: 'attribute_not_exists(n) OR n < :max',
        ExpressionAttributeValues: { ':uno': { N: '1' }, ':max': { N: String(max) }, ':vence': { N: String(vence) } },
      }));
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  },
  async guardarPedido(item) {
    await dynamo.send(new PutItemCommand({
      TableName: TABLE_NAME, Item: marshall(item, { removeUndefinedValues: true }), ConditionExpression: 'attribute_not_exists(pk)',
    }));
  },
  async marcarCorreo(pk, estado) {
    await dynamo.send(new UpdateItemCommand({
      TableName: TABLE_NAME, Key: { pk: { S: pk } },
      UpdateExpression: 'SET correo = :e', ExpressionAttributeValues: { ':e': { S: estado } },
    }));
  },
};

const archivos = {
  async guardar(clave, cuerpo, metadatos) {
    await s3.send(new PutObjectCommand({ Bucket: BUCKET_NAME, Key: clave, Body: cuerpo, ContentType: 'application/pdf', Metadata: metadatos }));
  },
};

const correo = {
  async enviar(mime) {
    await ses.send(new SendEmailCommand({ Content: { Raw: { Data: mime } } }));
  },
};

export const handler = crearHandler({ config: process.env, datos, archivos, correo });
