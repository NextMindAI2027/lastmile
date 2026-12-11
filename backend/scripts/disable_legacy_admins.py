"""Desactiva administradores que no correspondan a la cuenta operativa.

Uso desde ``backend``:

    python scripts/disable_legacy_admins.py --keep-email admin@example.com
    python scripts/disable_legacy_admins.py --keep-email admin@example.com --apply

Sin ``--apply`` solo muestra el resultado. Al desactivar una cuenta también
se incrementa su ``token_version`` para revocar cualquier sesión emitida.
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path

from sqlalchemy import select

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))


from app.auth.models import AppUser
from app.auth.security import revoke_user_sessions
from app.core.config import settings
from app.db.session import SessionLocal


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--keep-email",
        default="",
        help="Correo administrativo que se conserva. Si se omite, usa ADMIN_EMAIL.",
    )
    parser.add_argument(
        "--apply",
        action="store_true",
        help="Aplica los cambios. Sin esta opción solo se muestra el resultado.",
    )
    return parser.parse_args()


def main() -> int:
    args = _parse_args()
    keep_email = (args.keep_email or settings.admin_email).strip().lower()
    if not keep_email:
        print(
            "No se indicó la cuenta a conservar. Usa --keep-email o configura ADMIN_EMAIL.",
            file=sys.stderr,
        )
        return 2

    with SessionLocal() as db:
        admins = db.scalars(
            select(AppUser)
            .where(AppUser.role.in_(("admin", "administrador")))
            .order_by(AppUser.email)
        ).all()
        legacy = [
            admin
            for admin in admins
            if (admin.email or "").strip().lower() != keep_email
        ]
        if not legacy:
            print(f"No hay administradores distintos de {keep_email}.")
            return 0

        for admin in legacy:
            action = "DESACTIVAR" if args.apply else "DRY-RUN"
            print(f"[{action}] {admin.email} (activo={admin.is_active})")
            if args.apply:
                admin.is_active = False
                revoke_user_sessions(admin)

        if args.apply:
            db.commit()
            print(f"Se desactivaron {len(legacy)} administradores legados.")
        else:
            print("No se modificó nada. Repite con --apply para confirmar.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
