"""Guards de autorización reutilizables."""
from fastapi import Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth.schemas import AuthenticatedUser
from app.auth.security import get_current_user, normalize_role
from app.db.session import get_db
from app.profiles.models import Profile, ProfilePermission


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


def require_permission(permission_code: str, *, admin_only: bool = False):
    """Exige un permiso del catálogo ``profile_permissions``.

    El rol efectivo del administrador siempre se evalúa contra el perfil
    ``administrador`` aunque haya iniciado sesión con un perfil virtual.
    """

    def dependency(
        user: AuthenticatedUser = Depends(get_current_user),
        db: Session = Depends(get_db),
    ) -> AuthenticatedUser:
        if admin_only and not user.is_admin:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Solo administradores pueden acceder a este recurso",
            )
        profile_code = "administrador" if user.is_admin else normalize_role(user.role)
        profile = db.get(Profile, profile_code)
        if profile is None or not profile.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="No tienes un perfil activo para esta operación",
            )
        permission = db.get(ProfilePermission, (profile_code, permission_code))
        if permission is None:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"No tienes el permiso requerido: {permission_code}",
            )
        return user

    return dependency
