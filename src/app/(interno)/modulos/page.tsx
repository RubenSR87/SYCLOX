
import Link from "next/link";
import type { Route } from "next";
import styles from "./modulos.module.css";

type Modulo = {
  nombre: string;
  descripcion: string;
  codigo: string;
  ruta?: Route;
};

const modulos: Modulo[] = [
  {
    nombre: "Planeamiento",
    descripcion: "Programación y asignación de trabajos",
    codigo: "PL",
  },
  {
    nombre: "Producción",
    descripcion: "Órdenes, operaciones y avances",
    codigo: "PR",
    ruta: "/produccion",
  },
  {
    nombre: "Preparación técnica",
    descripcion: "Planos y documentos de fabricación",
    codigo: "PT",
  },
  {
    nombre: "Catálogo técnico",
    descripcion: "Componentes e historial",
    codigo: "CT",
    ruta: "/catalogo",
  },
  {
    nombre: "Calidad",
    descripcion: "Inspecciones y conformidad",
    codigo: "CA",
    ruta: "/calidad",
  },
  {
    nombre: "Materiales",
    descripcion: "Necesidades y consumos",
    codigo: "MA",
    ruta: "/materiales",
  },
  {
    nombre: "Comercial",
    descripcion: "Cotizaciones y solicitudes",
    codigo: "CO",
    ruta: "/comercial",
  },
  {
    nombre: "Administración",
    descripcion: "Procesos administrativos",
    codigo: "AD",
    ruta: "/administracion",
  },
  {
    nombre: "Gerencia",
    descripcion: "Supervisión de operaciones",
    codigo: "GE",
  },
];

export default function ModulosPage() {
  return (
    <main className={styles.portal}>
      <header className={styles.header}>
        <div>
          <span className={styles.eyebrow}>
            SYCLOX · HANEX S.A.C.
          </span>

          <h1>Centro de módulos</h1>

          <p>
            Selecciona el área de trabajo que deseas consultar.
          </p>
        </div>

        <span className={styles.demo}>
          Demostración
        </span>
      </header>

      <div className={styles.grid}>
        {modulos.map((modulo) => {
          const contenido = (
            <>
              <span className={styles.icono}>
                {modulo.codigo}
              </span>

              <h2>{modulo.nombre}</h2>

              <p>{modulo.descripcion}</p>

              <span className={styles.accion}>
                {modulo.ruta
                  ? "Abrir módulo →"
                  : "En preparación"}
              </span>
            </>
          );

          if (!modulo.ruta) {
            return (
              <article
                key={modulo.codigo}
                className={`${styles.card} ${styles.pendiente}`}
              >
                {contenido}
              </article>
            );
          }

          return (
            <Link
              key={modulo.codigo}
              href={modulo.ruta}
              className={styles.card}
            >
              {contenido}
            </Link>
          );
        })}
      </div>

      <footer className={styles.footer}>
        Los datos y permisos de esta pantalla son
        demostrativos.
      </footer>
    </main>
  );
}
