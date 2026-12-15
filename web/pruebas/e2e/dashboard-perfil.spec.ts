// ==========================================================================
// DASHBOARD SEGÚN EL PERFIL: el emprendedor y el proveedor ven solo sus datos (resumen de
// compras o ventas y consultar precios); el administrador ve el de toda la plataforma
// (dashboard/_componentes/DashboardPerfil.tsx, lib/resumen-perfil.ts)
// ==========================================================================
import { expect, test } from "@playwright/test";
import { type Cuenta, cerrarBase, crearCuenta, entrar, q, sufijo } from "./ayudas";

test.describe.serial("Dashboard según el perfil", () => {
  let prov: Cuenta;
  let emp: Cuenta;
  let ofertaId: number;
  const titulo = `Cuero resumen ${sufijo()}`;

  test.beforeAll(async () => {
    prov = await crearCuenta("Proveedor", `Curtiembre Resumen ${sufijo()}`, 1);
    emp = await crearCuenta("Emprendedor", `Taller Resumen ${sufijo()}`, 1);
    const [{ oferta_id }] = await q<{ oferta_id: number }>(
      `INSERT INTO ofertas (proveedor_id, titulo_material, categoria_id, precio, unidad_medida, distancia_simulada_km)
       VALUES ($1, $2, 1, 25, 'pie²', 10) RETURNING oferta_id`,
      [prov.id, titulo]
    );
    ofertaId = oferta_id;
    // Una compra completada (250) y una en proceso (75)
    for (const [monto, estado] of [
      [250, "Completado"],
      [75, "EnProceso"],
    ] as const)
      await q(
        `INSERT INTO tratos_cerrados (proveedor_id, emprendedor_id, tipo_origen, origen_id, descripcion_resumen, monto_total, precio_unitario, cantidad, unidad_medida, estado_trato)
         VALUES ($1, $2, 'Oferta', $3, $4, $5, 25, $6, 'pie²', $7)`,
        [prov.id, emp.id, ofertaId, titulo, monto, monto / 25, estado]
      );
  });
  // Se borra la publicación al terminar: si no, aparece cerca de los compradores de las otras
  // pruebas (p. ej. «a 30 km o menos de ti» en flujos.spec.ts). Los tratos quedan (no dependen de ella).
  test.afterAll(async () => {
    await q(`DELETE FROM ofertas WHERE oferta_id = $1`, [ofertaId]);
    await cerrarBase();
  });

  test("el emprendedor ve el resumen de sus compras y no los datos de la plataforma", async ({ browser }) => {
    const p = await entrar(browser, emp);
    await p.goto("/dashboard");
    await expect(p.locator(".hero-sub")).toContainText("Resumen de tus compras");
    const kpis = p.locator("#kpiGrid");
    await expect(kpis).toContainText("Gastado");
    await expect(kpis).toContainText("C$ 250.00");
    await expect(kpis).toContainText("C$ 75.00");
    await expect(p.locator("#cardContrapartes")).toContainText(prov.nombre);
    await expect(p.getByText("Usuarios por departamento")).toHaveCount(0);
    await expect(p.getByText("Actividad de la plataforma")).toHaveCount(0);
    await expect(p.getByText("Pujas recientes")).toHaveCount(0);

    // Consultar precios: el material elegido, su rango y lo que pagó
    await p.selectOption("#consultaCategoria", "1");
    const resultado = p.locator("#resultadoPrecio");
    await expect(resultado).toContainText("Promedio");
    await expect(resultado).toContainText("Tú pagaste en promedio C$ 25.00");
    await expect(p.getByRole("link", { name: /Ver en el mercado/ })).toHaveAttribute("href", "/mercado?categoria=1");
    await p.context().close();
  });

  test("el proveedor ve sus ventas y su publicación más vendida", async ({ browser }) => {
    const p = await entrar(browser, prov);
    await p.goto("/dashboard");
    await expect(p.locator(".hero-sub")).toContainText("Resumen de tus ventas");
    await expect(p.locator("#kpiGrid")).toContainText("Vendido");
    await expect(p.locator("#cardContrapartes")).toContainText(emp.nombre);
    await expect(p.locator("#publicacionesTop")).toContainText(titulo);
    await expect(p.locator("#publicacionesTop a")).toHaveAttribute("href", `/publicacion/${ofertaId}`);
    await p.context().close();
  });

  test("el administrador sigue viendo toda la plataforma", async ({ browser }) => {
    const p = await entrar(browser, { email: "admin@prueba.com", clave: "Admin123!" });
    await p.goto("/dashboard");
    await expect(p.locator(".hero-sub")).toContainText("Resumen de la actividad de EntreLazados");
    await expect(p.getByText("Usuarios por departamento")).toBeVisible();
    await expect(p.getByText("Pujas recientes")).toBeVisible();
    await p.context().close();
  });
});
