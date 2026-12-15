import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';

interface PeticionLlm {
  ruta: string;
  headers: IncomingHttpHeaders;
  cuerpo: Record<string, unknown>;
}

//servidor local que hace de proveedor: guarda lo que recibe y responde lo que pida la prueba
export async function crearProveedorLlm() {
  const peticiones: PeticionLlm[] = [];
  const siguiente: { estado: number; cuerpo: unknown; headers: Record<string, string> } = { estado: 200, cuerpo: null, headers: {} };
  const reiniciar = () => {
    peticiones.length = 0;
    siguiente.estado = 200;
    siguiente.cuerpo = { choices: [{ message: { content: 'listo' } }] };
    siguiente.headers = {};
  };
  reiniciar();

  const servidor = createServer((req, res) => {
    let texto = '';
    req.on('data', (parte: Buffer) => (texto += parte.toString()));
    req.on('end', () => {
      peticiones.push({ ruta: req.url ?? '', headers: req.headers, cuerpo: texto ? JSON.parse(texto) : {} });
      res.writeHead(siguiente.estado, { 'Content-Type': 'application/json', ...siguiente.headers });
      res.end(JSON.stringify(siguiente.cuerpo));
    });
  });
  await new Promise<void>((listo) => servidor.listen(0, '127.0.0.1', listo));

  return {
    url: `http://127.0.0.1:${(servidor.address() as AddressInfo).port}/v1`,
    peticiones,
    siguiente,
    reiniciar,
    cerrar: () => new Promise<void>((listo) => servidor.close(() => listo())),
  };
}
