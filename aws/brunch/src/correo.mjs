// Arma el correo con el PDF adjunto en formato MIME, para enviarlo con Amazon SES.
import { randomBytes } from 'node:crypto';

const asunto = t => `=?UTF-8?B?${Buffer.from(t, 'utf8').toString('base64')}?=`;
const base64 = buf => buf.toString('base64').replace(/.{1,76}/g, '$&\r\n');
const direccion = /^[^\s@<>",;]+@[^\s@<>",;]+\.[^\s@<>",;]+$/;

export function listaCorreos(texto) {
  const lista = String(texto || '').split(',').map(s => s.trim()).filter(Boolean);
  for (const d of lista) if (!direccion.test(d)) throw new Error(`Correo no válido en la configuración: ${d}`);
  return lista;
}

export function crearMime({ de, para, titulo, cuerpo, adjunto, nombreAdjunto }) {
  if (!direccion.test(de) || !para.length) throw new Error('Faltan el remitente o los destinatarios.');
  const limite = `ghost-${randomBytes(12).toString('hex')}`;
  const nombre = nombreAdjunto.replace(/[^\w.-]/g, '_');
  return Buffer.from([
    `From: Ghost Specialty Coffee <${de}>`,
    `To: ${para.join(', ')}`,
    `Subject: ${asunto(titulo)}`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/mixed; boundary="${limite}"`,
    '',
    `--${limite}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64(Buffer.from(cuerpo, 'utf8')),
    `--${limite}`,
    `Content-Type: application/pdf; name="${nombre}"`,
    `Content-Disposition: attachment; filename="${nombre}"`,
    'Content-Transfer-Encoding: base64',
    '',
    base64(adjunto),
    `--${limite}--`,
    '',
  ].join('\r\n'), 'utf8');
}
