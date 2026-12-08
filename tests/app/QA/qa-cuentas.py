"""Pruebas HTTP de cuentas ficticias. El destino se fija a loopback."""
import argparse
from concurrent.futures import ThreadPoolExecutor
import http.client
import json
import os
from pathlib import Path
import secrets
import tempfile
import threading
from http.cookies import SimpleCookie

DIR = Path(__file__).resolve().parent
ENV = DIR / ".env"
ROLES = {"PROP": "PRO", "REC": "REC", "MEC1": "MEC", "MEC2": "MEC", "MEC3": "MEC"}


def guardar(values):
    with tempfile.NamedTemporaryFile("w", dir=DIR, prefix=".env.", delete=False) as temp:
        temp.write("".join(f"{k}={v}\n" for k, v in values.items()))
    os.replace(temp.name, ENV)


def preparar():
    if ENV.exists():
        raise SystemExit("Ya existe el .env privado. Se conserva intacto.")
    values = {}
    for key in ROLES:
        values[key + "_USER"] = "qa." + key.lower()
        values[key + "_PASSWORD"] = secrets.token_urlsafe(32)
    guardar(values)


class Sesion:
    def __init__(self, port):
        self.port = port
        self.cookie = ""

    def pedir(self, path, status, body=None):
        con = http.client.HTTPConnection("127.0.0.1", self.port, timeout=15)
        headers = {"Cookie": self.cookie, "Content-Type": "application/json"}
        try:
            con.request("GET" if body is None else "POST", path,
                        None if body is None else json.dumps(body), headers)
            res = con.getresponse()
            if res.status != status:
                raise RuntimeError(f"{path}: HTTP {res.status}, esperado {status}")
            if res.getheader("Set-Cookie"):
                cookie = SimpleCookie(res.getheader("Set-Cookie"))
                self.cookie = "; ".join(f"{k}={v.value}" for k, v in cookie.items())
            return json.load(res)
        finally:
            con.close()

    def entrar(self, user, password, status=200):
        return self.pedir("/api/sesion", status, {"usuario": user, "contrasena": password})


def verificar(condition, message):
    if not condition:
        raise RuntimeError(message)


def probar(port):
    values = dict(line.split("=", 1) for line in ENV.read_text().splitlines())
    sesiones = {k: Sesion(port) for k in ROLES}
    prop = sesiones["PROP"]
    prop.entrar(values["PROP_USER"], values["PROP_PASSWORD"])
    conocidas = {u["usuario"]: u for u in prop.pedir("/api/usuarios", 200)["usuarios"]}
    for k, rol in ROLES.items():
        user = values[k + "_USER"]
        if user not in conocidas:
            prop.pedir("/api/usuarios", 201, {"usuario": user, "rol": rol, "nombre": f"Cuenta QA {k}",
                                             "contrasena": values[k + "_PASSWORD"]})

    def comprobar_identidad(k):
        s = sesiones[k]
        user = values[k + "_USER"]
        s.entrar(user, values[k + "_PASSWORD"])
        identity = s.pedir("/api/sesion", 200)["usuario"]
        verificar((identity["rol"], identity["usuario"]) == (ROLES[k], user), "Identidad inesperada")
        s.pedir("/api/usuarios", 200 if k == "PROP" else 403)
        s.pedir("/api/clientes/buscar", 403 if k.startswith("MEC") else 200, {"telefono": "5500000000"})
        return identity["id"]

    def simultaneas(action):
        barrier = threading.Barrier(len(ROLES))
        def iniciar(k):
            barrier.wait(timeout=10)
            return action(k)
        with ThreadPoolExecutor(len(ROLES)) as pool:
            return dict(zip(ROLES, pool.map(iniciar, ROLES)))

    ids = simultaneas(comprobar_identidad)
    verificar(len(set(ids.values())) == 5 and len({s.cookie for s in sesiones.values()}) == 5,
              "Se esperaban cinco identidades y cinco sesiones distintas")
    marca = secrets.randbelow(1_000_000)
    def operar(k):
        s = sesiones[k]
        if k.startswith("MEC"):
            return s.pedir("/api/ordenes", 200)["ordenes"]
        telefono = f"550{marca:06d}{int(k == 'REC')}"
        respuesta = s.pedir("/api/ordenes", 201, {
            "cliente": {"nombre": "Cliente Ficticio", "telefono": telefono},
            "bicicleta": {"marca": "Fixtura", "tipo": "Montaña", "color": "Rojo", "rodada": "26"},
            "comoLlega": "Recepción de prueba", "trabajo": "Revisión ficticia"
        })["orden"]
        verificar(respuesta["telefono"] == telefono, "La orden quedó ligada a otro cliente")
        return respuesta["folio"]

    results = simultaneas(operar)
    folios = [results[k] for k in ("PROP", "REC")]
    verificar(len(set(folios)) == 2, "Folio repetido")
    def comprobar_ordenes(k):
        s = sesiones[k]
        listado = s.pedir("/api/ordenes", 200)["ordenes"]
        for folio in folios:
            esperado = 0 if k.startswith("MEC") else 1
            verificar(sum(o["folio"] == folio for o in listado) == esperado, "Visibilidad de folio incorrecta")
        verificar(s.pedir("/api/sesion", 200)["usuario"]["id"] == ids[k], "Cambió la identidad")
    simultaneas(comprobar_ordenes)
    print("Concurrencia verificada. Folios:", *folios, flush=True)

    extra = Sesion(port)
    extra.entrar(values["PROP_USER"], values["PROP_PASSWORD"])
    for k in ("REC", "MEC1", "MEC2", "MEC3", "PROP"):
        user, anterior = values[k + "_USER"], values[k + "_PASSWORD"]
        nueva = secrets.token_urlsafe(32)
        prop.pedir(f"/api/usuarios/{ids[k]}/contrasena", 200, {"contrasena": nueva})
        values[k + "_PASSWORD"] = nueva
        guardar(values)
        sesiones[k].pedir("/api/sesion", 200 if k == "PROP" else 401)
        if k == "PROP":
            extra.pedir("/api/sesion", 401)
        nueva_sesion = Sesion(port)
        nueva_sesion.entrar(user, anterior, 401)
        identity = nueva_sesion.entrar(user, nueva)["usuario"]
        verificar(identity["id"] == ids[k], "Cuenta inesperada al iniciar sesión")
        print(f"{k}: rotación 200, anterior 401, nueva 200; sesión previa {200 if k == 'PROP' else 401}", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    cmds = parser.add_subparsers(dest="cmd", required=True)
    cmds.add_parser("preparar")
    cmds.add_parser("probar").add_argument("puerto", type=int)
    args = parser.parse_args()
    if args.cmd == "preparar":
        preparar()
    else:
        probar(args.puerto)
