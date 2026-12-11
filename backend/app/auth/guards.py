"""Guards de autorización reutilizables."""
from fastapi import Depends, HTTPException, status

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, normalize_role


def require_admin(
    user: AuthenticatedUser = Depends(get_current_user),
) -> AuthenticatedUser:
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Solo administradores pueden acceder a este recurso",
        )
    return user


def require_roles(*roles: str, allow_admin: bool = True):
    """Construye una dependencia que exige uno de los roles indicados."""
    allowed = {normalize_role(role) for role in roles}

    def dependency(
        user: AuthenticatedUser = Depends(get_current_user),
    ) -> AuthenticatedUser:
        if user.is_admin and allow_admin:
            return user
        if normalize_role(user.role) not in allowed:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes permisos para esta operación",
            )
        return user

    return dependency
