"""
03_benford.py — Validación E3: ley de Benford (primer dígito) con MAD de Nigrini
Caso simulado · Auditoría de calidad de datos del SEACE (OECE)

Uso:  export SEACE_LAB_DSN="host=/tmp/pg dbname=postgres user=postgres"
      python3 03_benford.py
La cadena de conexión se lee de una variable de entorno: nunca se escribe
una contraseña dentro del script.
"""
import math
import warnings
import os

import pandas as pd
import psycopg2
from scipy import stats

warnings.filterwarnings("ignore", category=UserWarning)  # aviso de pandas sobre DBAPI

DSN = os.environ.get("SEACE_LAB_DSN", "host=/tmp/pg dbname=postgres user=postgres")
BENFORD = {d: math.log10(1 + 1 / d) for d in range(1, 10)}


def primer_digito(monto: float) -> int:
    """Primer dígito significativo; sirve también para montos menores a 1."""
    return int(f"{abs(monto):e}"[0])


def benford(montos: pd.Series) -> dict:
    montos = montos[montos > 0].dropna().astype(float)
    n = len(montos)
    obs = montos.map(primer_digito).value_counts().reindex(range(1, 10), fill_value=0)
    tabla = pd.DataFrame({
        "digito": range(1, 10),
        "observado": obs.values,
        "frec_obs": obs.values / n,
        "frec_benford": [BENFORD[d] for d in range(1, 10)],
    })
    tabla["desviacion_pp"] = (tabla.frec_obs - tabla.frec_benford) * 100
    # MAD de Nigrini: no depende del tamaño de muestra (el chi² rechaza casi
    # siempre con N grande). Umbrales para el primer dígito:
    # < 0,006 conformidad cercana; 0,006–0,012 aceptable; 0,012–0,015 marginal;
    # > 0,015 no conformidad.
    mad = (tabla.frec_obs - tabla.frec_benford).abs().mean()
    if mad < 0.006:
        veredicto = "conformidad cercana"
    elif mad < 0.012:
        veredicto = "conformidad aceptable"
    elif mad <= 0.015:
        veredicto = "conformidad marginal"
    else:
        veredicto = "no conformidad"
    chi2, p = stats.chisquare(tabla.observado, [BENFORD[d] * n for d in range(1, 10)])
    return {"n": n, "tabla": tabla, "mad": mad, "veredicto": veredicto, "chi2": chi2, "p": p}


with psycopg2.connect(DSN) as conn:
    oc = pd.read_sql("SELECT monto_orden FROM seace_lab.ordenes_compra", conn)
    ct = pd.read_sql("SELECT monto_adjudicado FROM seace_lab.contratos", conn)

for nombre, serie in [("Órdenes de compra/servicio (contratos menores)", oc.monto_orden),
                      ("Contratos (montos adjudicados)", ct.monto_adjudicado)]:
    r = benford(serie)
    print("=" * 66)
    print(f"VALIDACIÓN E3 — Ley de Benford, primer dígito — {nombre}")
    print("=" * 66)
    print(f"Registros analizados: {r['n']:,}")
    print(r["tabla"].to_string(index=False, float_format=lambda x: f"{x:.4f}"))
    print(f"MAD = {r['mad']:.5f} → {r['veredicto']}")
    print(f"Chi² (8 gl) = {r['chi2']:.2f}; p = {r['p']:.2e}  (referencial)")
