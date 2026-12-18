import { useSearchParams } from 'react-router';
import { useProyecto } from '../proyectos/proyecto';
import { Llave } from '../ui/Estados';
import { RepExistencias } from './Existencias';
import { RepMovimientos } from './Movimientos';
import { RepConsumo } from './Consumo';
import { RepCostos } from './Costos';
import { RepIndicadores } from './Indicadores';

type Reporte = 'indicadores' | 'existencias' | 'movimientos' | 'consumo' | 'costos';

export function Reportes() {
  const proyecto = useProyecto();
  const [params, setParams] = useSearchParams();
  const REPORTES: { valor: Reporte; nombre: string; detalle: string; costos?: boolean }[] = [
    { valor: 'indicadores', nombre: 'Indicadores', detalle: 'Rendimiento por área contra el periodo anterior' },
    { valor: 'existencias', nombre: 'Existencias', detalle: 'Cantidades actuales y bajo mínimo' },
    { valor: 'movimientos', nombre: 'Movimientos por fechas', detalle: 'Entradas, salidas y ajustes en un rango' },
    { valor: 'consumo', nombre: 'Consumo por proyecto', detalle: 'Incluye proyectos archivados' },
    { valor: 'costos', nombre: 'Costos por proyecto', detalle: 'Recibido, consumido, en bodega y presupuesto', costos: true },
  ];
  const visibles = REPORTES.filter((r) => !r.costos || proyecto.permisos.verCostos);
  const actual = visibles.find((r) => r.valor === params.get('r')) ?? visibles[0]!;

  return (
    <div className="grid gap-4">
      <div>
        <h1 className="text-2xl font-bold">Reportes</h1>
        <p className="text-sm text-tenue">
          {proyecto.permisos.exportar ? '«Exportar a Excel» descarga lo que ves en pantalla, con los mismos filtros.' : 'Consulta en pantalla. Para descargar a Excel se necesita el permiso «exportar».'}
        </p>
      </div>

      <nav className="grid grid-cols-2 gap-2 lg:grid-cols-5" aria-label="Reportes">
        {visibles.map((r) => (
          <button key={r.valor} type="button" aria-current={actual.valor === r.valor ? 'page' : undefined}
            onClick={() => setParams({ r: r.valor }, { replace: true })}
            className={`tarjeta grid content-start gap-0.5 p-3 text-left ${actual.valor === r.valor ? 'border-tinta shadow-[inset_0_-3px_0_var(--color-acento)]' : 'hover:border-tinta'}`}>
            <span className="text-sm font-semibold leading-tight">{r.nombre} {r.costos && <Llave />}</span>
            <span className="text-xs text-tenue">{r.detalle}</span>
          </button>
        ))}
      </nav>

      {actual.valor === 'indicadores' && <RepIndicadores />}
      {actual.valor === 'existencias' && <RepExistencias />}
      {actual.valor === 'movimientos' && <RepMovimientos />}
      {actual.valor === 'consumo' && <RepConsumo />}
      {actual.valor === 'costos' && <RepCostos />}
    </div>
  );
}
