"""Shared alert API model/helpers re-exported from the intelligence API."""

from fastapi import HTTPException, status

from ..common import AlertRuleRequest, _channel_secret_key, _iso


def require_admin_role(conn, user: dict | None) -> None:
    """Raise unless the authenticated caller currently has the admin role."""
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sign in to manage shared resources",
            headers={"WWW-Authenticate": "Bearer"},
        )
    role = conn.execute("SELECT role FROM users WHERE id = ?", (user["id"],)).fetchone()
    if not role or role["role"] != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Administrator permission required")


def require_resource_mutation(conn, row, user: dict | None, resource_name: str) -> None:
    """Owners manage private rows; only admins manage ownerless shared rows.

    Private-resource misses deliberately return 404 to avoid confirming that
    another account owns a particular identifier. Shared resources are
    intentionally readable, so a denied shared mutation returns 403.
    """
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=f"Sign in to manage {resource_name}",
            headers={"WWW-Authenticate": "Bearer"},
        )
    owner_id = row["user_id"]
    if owner_id is not None:
        if owner_id != user["id"]:
            raise HTTPException(status_code=404, detail=f"{resource_name} not found")
        return
    require_admin_role(conn, user)


_CHANNEL_SECRET_MASK = "••••••"

__all__ = ["AlertRuleRequest", "_channel_secret_key", "_iso", "_CHANNEL_SECRET_MASK"]
