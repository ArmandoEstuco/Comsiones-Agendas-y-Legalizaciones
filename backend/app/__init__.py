from pathlib import Path

import psycopg

from flask import Flask, abort, send_from_directory
from werkzeug.exceptions import RequestEntityTooLarge

from .config import Config
from .extensions import jwt, limiter
from .routes.auth import auth_bp
from .routes.agendas import agendas_bp
from .routes.contratos import contratos_bp
from .routes.festivos import festivos_bp
from .routes.firmas import firmas_bp
from .routes.documentos import documentos_bp
from .routes.legalizaciones import legalizaciones_bp
from .routes.notificaciones import notificaciones_bp
from .routes.perfil import perfil_bp
from .routes.salud import salud_bp


FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


def create_app(config_class=Config):
    app = Flask(__name__, static_folder=None)
    app.config.from_object(config_class)
    app.config.setdefault("FRONTEND_DIST", FRONTEND_DIST)

    limiter.init_app(app)
    jwt.init_app(app)

    app.register_blueprint(salud_bp, url_prefix="/api/salud")
    app.register_blueprint(auth_bp, url_prefix="/api/auth")
    app.register_blueprint(agendas_bp, url_prefix="/api/agendas")
    app.register_blueprint(contratos_bp, url_prefix="/api/contratos")
    app.register_blueprint(festivos_bp, url_prefix="/api/dias-festivos")
    app.register_blueprint(firmas_bp, url_prefix="/api/agendas")
    app.register_blueprint(documentos_bp, url_prefix="/api/agendas")
    app.register_blueprint(legalizaciones_bp, url_prefix="/api/legalizaciones")
    app.register_blueprint(notificaciones_bp, url_prefix="/api/notificaciones")
    app.register_blueprint(perfil_bp, url_prefix="/api/perfil")

    def serve_frontend(path=""):
        dist_dir = Path(app.config["FRONTEND_DIST"]).resolve()
        index_file = dist_dir / "index.html"
        if not index_file.is_file():
            abort(404)
        if not path:
            return send_from_directory(str(dist_dir), "index.html")

        normalized_path = path.replace("\\", "/")
        path_parts = normalized_path.split("/")
        if any(
            part in {".", ".."} or part.startswith(".")
            for part in path_parts
        ):
            abort(404)
        if path_parts[0].lower() in {
            "api",
            "backend",
            "database",
            "docs",
            "frontend",
            "init",
            "node_modules",
            "static",
        }:
            abort(404)

        candidate = (dist_dir / normalized_path).resolve()
        if not candidate.is_relative_to(dist_dir):
            abort(404)
        if candidate.is_file():
            return send_from_directory(str(dist_dir), normalized_path)

        filename = path_parts[-1]
        if path_parts[0].lower() == "assets" or "." in filename:
            abort(404)
        return send_from_directory(str(dist_dir), "index.html")

    @app.get("/")
    def frontend_root():
        return serve_frontend()

    @app.get("/<path:path>")
    def frontend_path(path):
        return serve_frontend(path)

    @app.errorhandler(psycopg.Error)
    def handle_database_error(error):
        app.logger.error("Error de PostgreSQL: %s", type(error).__name__)
        return {"mensaje": "El servicio de base de datos no está disponible"}, 503

    @app.errorhandler(404)
    def handle_not_found(_error):
        return {"mensaje": "Ruta no encontrada"}, 404

    @app.errorhandler(429)
    def handle_rate_limit(_error):
        return {"mensaje": "Demasiados intentos. Intente nuevamente más tarde."}, 429

    @app.errorhandler(RequestEntityTooLarge)
    def handle_request_too_large(_error):
        return {
            "mensaje": "La imagen supera el tamaño máximo de 1 MB"
        }, 413

    return app
