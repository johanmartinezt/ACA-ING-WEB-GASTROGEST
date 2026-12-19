# Modelo de datos de GastroGest

## Alcance

Este modelo sigue los requisitos RF-01 a RF-21 del documento de propuesta. El catálogo de platos y cócteles es opcional según RF-22 y RF-23, por lo que no se incorpora a la base de datos inicial. La solución utiliza cinco tablas. Las entidades del CRUD obligatorio son `reservations` y `tasks`.

## Diagrama entidad relación

```mermaid
erDiagram
    SPACES ||--o{ RESERVATIONS : ocupa
    RESERVATIONS ||--o{ TASKS : requiere
    RESERVATIONS ||--o{ RESERVATION_DECORATIONS : solicita
    DECORATIONS ||--o{ RESERVATION_DECORATIONS : integra

    SPACES {
      integer id PK
      text name UK
      text type
      boolean active
    }
    RESERVATIONS {
      integer id PK
      integer space_id FK
      text customer_name
      text customer_phone
      date reservation_date
      time reservation_time
      integer guests
      text status
      text notes
      text created_at
    }
    TASKS {
      integer id PK
      integer reservation_id FK
      text title
      text responsible
      text status
      text created_at
    }
    DECORATIONS {
      integer id PK
      text name UK
      boolean active
    }
    RESERVATION_DECORATIONS {
      integer reservation_id PK, FK
      integer decoration_id PK, FK
    }
```

## Función de cada tabla

| Tabla | Información guardada | Requisitos |
| --- | --- | --- |
| `spaces` | Mesas y salón disponibles. El tipo de reserva se obtiene del espacio seleccionado. | RF-04, RF-05, RF-11 |
| `reservations` | Cliente, teléfono, fecha, hora, personas, estado y notas. La cancelación conserva el registro. | RF-01, RF-04 a RF-12 |
| `tasks` | Descripción, responsable y estado de cada tarea vinculada a una reserva. | RF-02, RF-16 a RF-21 |
| `decorations` | Opciones fijas de decoración. | RF-13 |
| `reservation_decorations` | Selección de cero o varias decoraciones por reserva de salón. | RF-14, RF-15 |

Los nombres y teléfonos permanecen en `reservations` porque el sistema no gestiona cuentas de clientes. El responsable permanece como texto en `tasks` porque RF-16 no exige cuentas de empleados. Las decoraciones se relacionan por filas, sin guardar listas como JSON.

## Reglas de integridad

1. Una tarea siempre apunta a una reserva existente. La reserva se cancela mediante su estado para conservar el historial de tareas, según RF-12.
2. La combinación de espacio, fecha y hora es única mientras la reserva no esté cancelada. Esta regla compara la misma hora exacta, como establece el documento. No modela duración ni solapamientos parciales.
3. Solo las reservas del salón pueden tener decoraciones. El backend debe comprobar esta regla antes de guardar la relación.
4. El backend debe comprobar los campos obligatorios, que `guests` sea entero positivo y que la fecha y hora no hayan pasado. La base de datos también impide cantidades no positivas y textos obligatorios vacíos.
5. Los estados válidos de reservas y tareas están limitados por restricciones de la base de datos.

## Correspondencia con el frontend actual

| Frontend | Base de datos |
| --- | --- |
| `id` | `reservations.id` o `tasks.id` |
| `name`, `phone` | `customer_name`, `customer_phone` |
| `type`, `resource` | `spaces.type`, `spaces.name` mediante `space_id` |
| `date`, `time` | `reservation_date`, `reservation_time` |
| `guests`, `notes`, `status` | Campos de `reservations` con el mismo nombre |
| `decorations` | Filas de `reservation_decorations` unidas con `decorations` |
| `reservationId`, `title`, `responsible`, `status` | `tasks.reservation_id`, `title`, `responsible`, `status` |

La API entrega el arreglo `decorations` que espera React. El arreglo se construye a partir de las filas relacionadas. La información persistida en MySQL queda normalizada.

## Persistencia local

El archivo [`schema.sql`](../backend/src/database/schema.sql) crea la base `gastrogest` en MySQL Server 8.0, las cinco tablas, sus claves, índices y catálogos operativos. Puede abrirse y ejecutarse desde MySQL Workbench. La base queda visible en el panel **Schemas** después de actualizarlo. El script no elimina datos existentes.

MySQL no admite el índice parcial utilizado en el esquema SQLite anterior. La columna calculada `active_slot` vale 1 para reservas que bloquean el horario y NULL para las canceladas. La clave única permite varias cancelaciones históricas y bloquea dos reservas activas del mismo espacio, fecha y hora. Esta columna es interna y no se muestra en el frontend.

El servidor local debe estar iniciado y el usuario de MySQL debe tener permiso para crear la base y las tablas. El backend usa `mysql2` y variables de entorno para conectarse. Las rutas REST de reservas y tareas están implementadas; el menú sigue siendo un catálogo estático opcional.
