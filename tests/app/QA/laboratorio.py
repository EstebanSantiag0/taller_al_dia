"""Arranque del laboratorio local. Desde la raíz: python3 tests/app/QA/laboratorio.py -h"""
import argparse
import os
from pathlib import Path
import secrets
import subprocess
import time

QA = Path(__file__).resolve().parent
APP = QA.parents[2] / "app"
CONTAINER = "taller-qa-919ffa0"
PORT = 38461
DB = "taller_qa"
SECRET = QA / ".env.postgres"
NODE = os.environ.get("QA_NODE", "node")


def run(*args, **kwargs):
    return subprocess.run(args, check=True, **kwargs)


def database():
    if not SECRET.exists():
        with open(SECRET, "x", opener=lambda p, f: os.open(p, f, 0o600)) as file:
            file.write("POSTGRES_PASSWORD=" + secrets.token_hex(32) + "\n")
    run("docker", "run", "-d", "--name", CONTAINER, "--env-file", str(SECRET),
        "-e", "POSTGRES_DB=" + DB, "--memory", "512m", "--cpus", "2",
        "-p", f"127.0.0.1:{PORT}:5432", "postgres:17-alpine")


def connection(database_name=DB):
    password = SECRET.read_text().strip().split("=", 1)[1]
    return {**os.environ, "DATABASE_URL": f"postgres://postgres:{password}@127.0.0.1:{PORT}/{database_name}"}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("accion", choices=["crear-bd", "migrar", "propietario", "servir", "regresion"])
    action = parser.parse_args().accion
    if action == "crear-bd":
        database()
        return
    if action == "regresion":
        # Cada ejecución usa una base recién creada, separada de las cinco cuentas.
        nombre = "qa_regresion_" + secrets.token_hex(6)
        run("docker", "exec", CONTAINER, "createdb", "-U", "postgres", nombre)
        env = connection(nombre)
        try:
            run(NODE, "scripts/preparar-bd.js", cwd=APP, env=env)
            run(NODE, "--test", "--test-reporter=spec", "test/entrega2.test.js", cwd=APP, env=env)
        finally:
            run("docker", "exec", CONTAINER, "dropdb", "-U", "postgres", nombre)
        return
    env = connection()
    if action == "migrar":
        for _ in range(60):
            if subprocess.run(["docker", "exec", CONTAINER, "pg_isready", "-q", "-h",
                               "127.0.0.1", "-U", "postgres", "-d", DB]).returncode == 0:
                break
            time.sleep(0.5)
        run(NODE, "scripts/preparar-bd.js", env=env, cwd=APP)
    elif action == "propietario":
        credentials = dict(line.split("=", 1) for line in (QA / ".env").read_text().splitlines()
                           if line and not line.startswith("#"))
        env.update(PROPIETARIO_USUARIO=credentials["PROP_USER"],
                   PROPIETARIO_NOMBRE="Propietario QA",
                   PROPIETARIO_CONTRASENA=credentials["PROP_PASSWORD"])
        run(NODE, "scripts/crear-propietario.js", env=env, cwd=APP, stdin=subprocess.DEVNULL)
    else:
        os.chdir(APP)
        os.execvpe(NODE, [NODE, "--input-type=module", "-e",
                   "import {crearPool} from './src/bd.js';"
                   "import {crearServidor} from './src/servidor.js';"
                   "crearServidor(crearPool()).listen(38462,'127.0.0.1');"], env)


if __name__ == "__main__":
    main()
