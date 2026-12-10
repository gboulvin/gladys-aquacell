# AquaCell

Descalcificadores Culligan AquaCell: nivel de sal, autonomía restante y alertas.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **AquaCell** y haga clic en **Instalar**.
3. Espere a que arranque el contenedor: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** y rellene:

- **Correo** y **Contraseña**: los de su app AquaCell (el descalcificador debe tener su i-Lid y estar configurado en la app). Gladys guarda la contraseña y nunca la registra.
- **Marca**: AquaCell (por defecto) o Harvey, según la app que use.
- **Intervalo de actualización**: cada cuánto se lee la nube (15 minutos por defecto; los equipos informan varias veces al día).
- **Umbral de sal baja**: la autonomía restante, en días, por debajo de la cual se activa el disparador _Sal a punto de agotarse_ (14 por defecto).

Guarde y pulse **Probar la conexión**: la integración indica cuántos descalcificadores ha encontrado.

## Uso

Abra **Descubrimiento** y busque: se ofrece cada descalcificador de la cuenta. Cada dispositivo expone el nivel de sal y la autonomía de los depósitos izquierdo y derecho, la autonomía restante, la calidad WiFi (alta = 100, media = 60, baja = 30) y la batería de la i-Lid. Todos los dispositivos se leen con una sola petición a la nube en el intervalo elegido. La integración usa solo la nube de AquaCell (requiere internet) y funciona en cualquier país donde funcione la app AquaCell.

## Escenas y paneles

**Disparadores**: _Sal a punto de agotarse_ (autonomía bajo el umbral), _i-Lid retirada_ y _Descalcificador sin conexión_ (sin informes desde hace 48 horas). Cada uno se activa una vez por cambio, con el nombre del equipo, la autonomía restante y los niveles de sal como variables, y se filtra por descalcificador.

**Acción**: _Actualizar los descalcificadores_ lee la nube ahora y devuelve el número de equipos y la autonomía mínima.

**Widget**: _Estado de la sal_ muestra dos indicadores en directo y una fila de color por descalcificador (verde, naranja bajo el doble del umbral, rojo bajo el umbral), con botón de actualización.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad Gladys](https://community.gladysassistant.com) o abra una issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-aquacell/issues).
