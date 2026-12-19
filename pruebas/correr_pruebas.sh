#!/usr/bin/env bash
# Prueba las migraciones en un PostgreSQL 17 desechable con Docker.
# Uso (desde la raíz del repo, en Git Bash):  bash pruebas/correr_pruebas.sh
set -euo pipefail
cd "$(dirname "$0")/.."

CONT=inv-pg-test
TMP="${TEMP:-/tmp}"

if ! docker ps --format '{{.Names}}' | grep -qx "$CONT"; then
  docker rm -f "$CONT" >/dev/null 2>&1 || true
  docker run -d --name "$CONT" -e POSTGRES_PASSWORD=prueba postgres:17-alpine >/dev/null
fi
# La imagen de postgres arranca un servidor temporal para inicializarse y luego se
# reinicia: hay que esperar el segundo «ready», no el primero (falla en GitHub Actions).
for _ in $(seq 1 60); do
  [ "$(docker logs "$CONT" 2>&1 | grep -c 'database system is ready to accept connections')" -ge 2 ] && break
  sleep 1
done
for _ in $(seq 1 30); do docker exec "$CONT" pg_isready -U postgres >/dev/null 2>&1 && break; sleep 1; done

psqlc() { docker exec -i "$CONT" psql -U postgres -d inv -v ON_ERROR_STOP=1 "$@"; }

echo "== Base limpia + migraciones"
docker exec "$CONT" psql -U postgres -qc "drop database if exists inv with (force)" -c "create database inv"
cat pruebas/00_stub_supabase.sql supabase/migrations/*.sql | psqlc -q

echo "== Permisos y flujos"
psqlc -q < pruebas/10_pruebas_flujos.sql | tail -8

echo "== Niveles y frentes"
psqlc -q < pruebas/20_pruebas_frentes.sql | tail -8

echo "== Presupuesto por nivel o frente"
psqlc -q < pruebas/30_pruebas_presupuesto_frentes.sql | tail -8

echo "== Cotizaciones y comparativo"
psqlc -q < pruebas/40_pruebas_cotizaciones.sql | tail -8

echo "== Transporte, recepción y diferencias"
psqlc -q < pruebas/50_pruebas_recepcion.sql | tail -8

echo "== Expediente, imprevistos y proyección"
psqlc -q < pruebas/60_pruebas_expediente.sql | tail -8

echo "== 2FA del admin, invitados y envíos duplicados"
psqlc -q < pruebas/70_pruebas_endurecimiento.sql | tail -8

echo "== Indicadores por área"
psqlc -q < pruebas/80_pruebas_indicadores.sql | tail -8

echo "== Mínimo por proyecto"
psqlc -q < pruebas/90_pruebas_minimos.sql | tail -8

echo "== Aprobación parcial de requisiciones"
psqlc -q < pruebas/91_pruebas_aprobacion_parcial.sql | tail -8

echo "== Traslados entre obras"
psqlc -q < pruebas/92_pruebas_traslados.sql | tail -8

echo "== Conteo físico guiado"
psqlc -q < pruebas/93_pruebas_conteo.sql | tail -8

echo "== Rango CEO"
psqlc -q < pruebas/94_pruebas_ceo.sql | tail -8

echo "== Roles nuevos (suplente, jefe de bodega, supervisor, auxiliar)"
psqlc -q < pruebas/95_pruebas_roles_nuevos.sql | tail -8

echo "== Datos y ubicación del proyecto"
psqlc -q < pruebas/96_pruebas_datos_proyecto.sql | tail -8

echo "== Dos salidas simultáneas del mismo material"
psqlc -qtA <<'SQL' >/dev/null
select pruebas.usuario('bodeguero'); set role authenticated;
select public.registrar_carga_inicial(pruebas.v('pa'), jsonb_build_array(
  jsonb_build_object('material_id', pruebas.v('thhn'), 'cantidad', 270, 'unidad', 'm')));
SQL
psqlc -qtA > "$TMP/inv_a.out" 2>&1 <<'SQL' &
select pruebas.usuario('bodeguero'); set role authenticated;
begin;
select public.registrar_salida(pruebas.v('pa'), jsonb_build_array(jsonb_build_object(
  'material_id', pruebas.v('thhn'), 'cantidad', 200, 'unidad', 'm')), 'Simultánea A', null, 'Persona A');
select pg_sleep(3);
commit;
SQL
sleep 1
psqlc -qtA > "$TMP/inv_b.out" 2>&1 <<'SQL' || true
select pruebas.usuario('residente'); set role authenticated;
select public.registrar_salida(pruebas.v('pa'), jsonb_build_array(jsonb_build_object(
  'material_id', pruebas.v('thhn'), 'cantidad', 200, 'unidad', 'm')), 'Simultánea B', null, 'Persona B');
SQL
wait
SALDO=$(docker exec "$CONT" psql -U postgres -d inv -tAc \
  "select cantidad from public.saldos s join public.materiales m on m.id = s.material_id join public.proyectos p on p.id = s.proyecto_id where m.codigo = 'CAB-THHN-12' and p.codigo = 'DEMO-A'")
if grep -q "Stock insuficiente" "$TMP/inv_b.out" && [ "$SALDO" = "70.0000" ]; then
  echo "OK: la segunda salida esperó, vio 70 m y fue rechazada. Saldo final: $SALDO"
else
  echo "FALLA: saldo final $SALDO"; cat "$TMP/inv_b.out"; exit 1
fi
