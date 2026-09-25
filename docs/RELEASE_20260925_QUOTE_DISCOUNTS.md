# Ecuaci?n y descuentos de cotizaci?n

Release preparada para Hetzner sobre `20284f30964814a710c89501892208169da99535`.

El porcentaje de servicio se aplica a base tarifaria m?s peaje, derecho de piso,
mascotas y compras adicionales. Despu?s se agrega WT confirmado al cierre; se resta
un descuento manual opcional (porcentaje o monto fijo) y se calcula IVA sobre el neto.

Operaciones permite elegir un solo descuento, registrar su motivo y revisar el total.
Se validan rango, centavos, motivo y subtotal disponible. El guardado audita usuario,
fecha, selecci?n e importes; las pesta?as anteriores preservan descuentos existentes.
Las cotizaciones aceptadas permanecen bloqueadas. Cambiar tipo, valor o motivo de un
descuento publicado requiere volver a publicar antes de aceptar.

La plantilla PDF `2026.09.4` muestra el descuento y conserva las plantillas anteriores.
Los snapshots y PDFs emitidos no se reescriben. No requiere migraci?n, nuevos secretos
ni dependencias. Alcance de activaci?n: API y OPS; conserva los despliegues anteriores.

Rollback: preservar im?genes API/OPS previas y activar con override ?nicamente esos
servicios. Antes de retroceder, revisar si ya hay descuentos guardados: el c?digo
anterior no los interpreta. Si los hay, corregir hacia adelante; no restaurar la base
ni borrar cotizaciones como mecanismo autom?tico de reversi?n.
