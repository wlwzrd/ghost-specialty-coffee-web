// Punto de entrada en AWS Lambda: conecta el handler con DynamoDB, S3 y SES.
// El SDK de AWS v3 ya viene en el runtime nodejs22.x; solo pdf-lib se empaqueta.
import { DynamoDBClient, UpdateItemCommand, PutItemCommand, GetItemCommand, QueryCommand, DeleteItemCommand, ConditionalCheckFailedException } from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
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
  // Candado de "una solicitud abierta por habitación". Se puede tomar si no existe o si ya venció.
  async abrirHabitacion(habitacion, id, vence, ahora) {
    try {
      await dynamo.send(new PutItemCommand({
        TableName: TABLE_NAME, Item: { pk: { S: `abierta#${habitacion}` }, solicitud: { S: id }, vence: { N: String(vence) } },
        ConditionExpression: 'attribute_not_exists(pk) OR vence < :ahora', ExpressionAttributeValues: { ':ahora': { N: String(ahora) } },
      }));
      return true;
    } catch (e) {
      if (e instanceof ConditionalCheckFailedException) return false;
      throw e;
    }
  },
  async liberarHabitacion(habitacion, id) {
    try {
      await dynamo.send(new DeleteItemCommand({
        TableName: TABLE_NAME, Key: { pk: { S: `abierta#${habitacion}` } },
        ConditionExpression: 'solicitud = :id', ExpressionAttributeValues: { ':id': { S: id } },
      }));
    } catch (e) {
      if (!(e instanceof ConditionalCheckFailedException)) throw e; // ya la ocupa otra solicitud
    }
  },
  async guardarSolicitud(item) {
    await dynamo.send(new PutItemCommand({ TableName: TABLE_NAME, Item: marshall(item, { removeUndefinedValues: true }), ConditionExpression: 'attribute_not_exists(pk)' }));
  },
  async leerSolicitud(pk) {
    const r = await dynamo.send(new GetItemCommand({ TableName: TABLE_NAME, Key: { pk: { S: pk } }, ConsistentRead: true }));
    return r.Item ? unmarshall(r.Item) : null;
  },
  // Índice "Abiertas": solo lo tienen las solicitudes con el atributo cola (pendientes o en preparación).
  async listarAbiertas() {
    const items = [];
    let inicio;
    do {
      const r = await dynamo.send(new QueryCommand({
        TableName: TABLE_NAME, IndexName: 'Abiertas', KeyConditionExpression: 'cola = :c',
        ExpressionAttributeValues: { ':c': { S: 'abiertas' } }, ExclusiveStartKey: inicio,
      }));
      items.push(...r.Items.map(i => unmarshall(i)));
      inicio = r.LastEvaluatedKey;
    } while (inicio);
    return items;
  },
  async marcarSolicitud(pk, estado) {
    await dynamo.send(new UpdateItemCommand({
      TableName: TABLE_NAME, Key: { pk: { S: pk } }, UpdateExpression: 'SET estado = :e',
      ConditionExpression: 'attribute_exists(cola)', ExpressionAttributeValues: { ':e': { S: estado } },
    }));
  },
  async cerrarSolicitud(pk, estado, extra) {
    const valores = marshall({ ':e': estado, ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`:${k}`, v])) });
    await dynamo.send(new UpdateItemCommand({
      TableName: TABLE_NAME, Key: { pk: { S: pk } },
      UpdateExpression: `SET estado = :e${Object.keys(extra).map(k => `, ${k} = :${k}`).join('')} REMOVE cola`,
      ConditionExpression: 'attribute_exists(cola)', ExpressionAttributeValues: valores,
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
