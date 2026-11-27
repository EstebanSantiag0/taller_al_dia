// RF-001 Registrar bicicleta y abrir orden. PER-001: Recepción y propietario.
import { transaccion } from './bd.js';
import { ErrorApp, datosInvalidos } from './errores.js';
import { revisor, objeto, esId } from './validacion.js';

const noEncontrada = () => new ErrorApp(404, 'ERR-001', 'Acceso no autorizado');

async function clientesConTelefono(bd, telefono) {
  const { rows } = await bd.query(
    `select c.id, c.nombre, c.telefono,
            coalesce(json_agg(json_build_object('id', b.id, 'marca', b.marca, 'tipo', b.tipo, 'color', b.color,
              'rodada', b.rodada, 'numeroSerie', b.numero_serie) order by b.id)
              filter (where b.id is not null), '[]') as bicicletas
       from taller.cliente c left join taller.bicicleta b on b.cliente_id = c.id
      where c.telefono = $1 group by c.id order by c.id`, [telefono]);
  return rows;
}

/** Si el teléfono ya existe, se ofrece el cliente registrado. */
export async function buscarClientes(bd, telefono) {
  const v = revisor();
  const digitos = v.telefono(telefono);
  v.terminar();
  return clientesConTelefono(bd, digitos);
}

function validar(cuerpo) {
  const datos = objeto(cuerpo);
  const cliente = objeto(datos.cliente);
  const bici = objeto(datos.bicicleta);
  const v = revisor();
  const orden = {};

  if (cliente.id !== undefined) {
    if (!esId(cliente.id)) v.campos.cliente = 'Elija un cliente registrado.';
    orden.cliente = { id: cliente.id };
  } else {
    orden.cliente = {
      nombre: v.texto(cliente.nombre, 'nombre', 'el nombre del cliente', { min: 2, max: 100 }),
      telefono: v.telefono(cliente.telefono),
      confirmarNuevo: cliente.confirmarNuevo === true,
    };
  }

  if (bici.id !== undefined) {
    if (!esId(bici.id) || cliente.id === undefined) v.campos.bicicleta = 'Elija una bicicleta de este cliente.';
    orden.bicicleta = { id: bici.id };
  } else {
    orden.bicicleta = {
      marca: v.texto(bici.marca, 'marca', 'la marca', { max: 40 }),
      tipo: v.texto(bici.tipo, 'tipo', 'el tipo', { max: 40 }),
      color: v.texto(bici.color, 'color', 'el color', { max: 40 }),
      rodada: v.texto(bici.rodada, 'rodada', 'la rodada', { max: 10 }),
      numeroSerie: v.texto(bici.numeroSerie, 'numeroSerie', 'el número de serie', { max: 40, opcional: true }),
    };
  }

  orden.comoLlega = v.texto(datos.comoLlega, 'comoLlega', 'cómo llega la bicicleta', { max: 500 });
  orden.trabajo = v.texto(datos.trabajo, 'trabajo', 'el trabajo solicitado', { max: 500 });
  v.terminar();
  return orden;
}

/** Cliente, bicicleta y orden se guardan juntos: si algo falla, no se crea nada. */
export async function crear(bd, actor, cuerpo) {
  const datos = validar(cuerpo);
  const folio = await transaccion(bd, async (tx) => {
    let clienteId = datos.cliente.id;
    if (clienteId !== undefined) {
      const { rowCount } = await tx.query('select 1 from taller.cliente where id = $1', [clienteId]);
      if (!rowCount) throw datosInvalidos({ cliente: 'Elija un cliente registrado.' });
    } else {
      const { nombre, telefono, confirmarNuevo } = datos.cliente;
      // Dos registros simultáneos con el mismo teléfono se atienden uno después del otro.
      await tx.query('select pg_advisory_xact_lock(hashtext($1))', [telefono]);
      if (!confirmarNuevo) {
        const clientes = await clientesConTelefono(tx, telefono);
        if (clientes.length) {
          throw new ErrorApp(409, 'CLIENTE_REGISTRADO',
            'Este teléfono ya está registrado. Elija el cliente o confirme que es otra persona.', { clientes });
        }
      }
      ({ rows: [{ id: clienteId }] } = await tx.query(
        'insert into taller.cliente (nombre, telefono, creado_por) values ($1, $2, $3) returning id',
        [nombre, telefono, actor.id]));
    }

    let biciId = datos.bicicleta.id;
    if (biciId !== undefined) {
      const { rowCount } = await tx.query('select 1 from taller.bicicleta where id = $1 and cliente_id = $2',
        [biciId, clienteId]);
      if (!rowCount) throw datosInvalidos({ bicicleta: 'Elija una bicicleta de este cliente.' });
    } else {
      const b = datos.bicicleta;
      ({ rows: [{ id: biciId }] } = await tx.query(
        `insert into taller.bicicleta (cliente_id, marca, tipo, color, rodada, numero_serie)
         values ($1, $2, $3, $4, $5, $6) returning id`,
        [clienteId, b.marca, b.tipo, b.color, b.rodada, b.numeroSerie]));
    }

    const { rows: [{ valor }] } = await tx.query(
      "update taller.contador set valor = valor + 1 where nombre = 'folio' returning valor");
    const nuevo = `ORD-${valor}`;
    const { rows: [{ id }] } = await tx.query(
      `insert into taller.orden (folio, bicicleta_id, como_llega, trabajo_solicitado, creada_por)
       values ($1, $2, $3, $4, $5) returning id`,
      [nuevo, biciId, datos.comoLlega, datos.trabajo, actor.id]);
    await tx.query('insert into taller.bitacora (orden_id, autor_id, texto) values ($1, $2, $3)',
      [id, actor.id, 'Recibida.']);
    return nuevo;
  });
  return detalle(bd, folio);
}

const BASE = `
  select o.id, o.folio, o.estado, o.creada, o.como_llega as "comoLlega", o.trabajo_solicitado as trabajo,
         c.nombre as cliente, c.telefono,
         b.marca, b.tipo, b.color, b.rodada, b.numero_serie as "numeroSerie"
    from taller.orden o
    join taller.bicicleta b on b.id = o.bicicleta_id
    join taller.cliente c on c.id = b.cliente_id`;

/** Lista sencilla para consultar lo registrado. La búsqueda (RF-007) es de una entrega posterior. */
export async function listar(bd) {
  const { rows } = await bd.query(`${BASE} order by o.id desc limit 100`);
  return rows.map(({ id, ...orden }) => orden);
}

export async function detalle(bd, folio) {
  const { rows } = await bd.query(`${BASE} where o.folio = $1`, [folio]);
  if (!rows.length) throw noEncontrada();
  const { id, ...orden } = rows[0];
  const bitacora = await bd.query(
    `select e.instante, u.nombre as autor, e.texto from taller.bitacora e
       join taller.usuario u on u.id = e.autor_id where e.orden_id = $1 order by e.id`, [id]);
  return { ...orden, bitacora: bitacora.rows };
}
